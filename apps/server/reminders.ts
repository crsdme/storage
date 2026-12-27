import type { Library } from "./library";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
// User text travels as data, never as PowerShell source.
const script = String.raw`
$ErrorActionPreference='Stop'
$appId='Storage.Desktop'
$logo=(Get-Item -LiteralPath $env:STORAGE_LOGO).FullName
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime] > $null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType=WindowsRuntime] > $null
$xml=[Windows.Data.Xml.Dom.XmlDocument]::new()
$xml.LoadXml('<toast><visual><binding template="ToastGeneric"><image placement="appLogoOverride"/></binding></visual></toast>')
$xml.SelectSingleNode('//image').SetAttribute('src',([uri]$logo).AbsoluteUri)
$binding=$xml.SelectSingleNode('//binding')
$titleNode=$xml.CreateElement('text')
$titleNode.InnerText=$env:STORAGE_TITLE
[void]$binding.AppendChild($titleNode)
if ($env:STORAGE_BODY) {
  $bodyNode=$xml.CreateElement('text')
  $bodyNode.InnerText=$env:STORAGE_BODY
  [void]$binding.AppendChild($bodyNode)
}
$toast=[Windows.UI.Notifications.ToastNotification]::new($xml)
if ($env:STORAGE_VALIDATE -eq '1') { [Console]::OutputEncoding=[Text.Encoding]::UTF8; $toast.Content.GetXml(); exit }
$registration=[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\AppUserModelId\Storage.Desktop')
try {
  $registration.SetValue('DisplayName','Storage')
  $registration.SetValue('IconUri',$logo)
  $registration.SetValue('IconBackgroundColor','0')
} finally {
  $registration.Dispose()
}
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)`;
export async function windowsAlert(message: string, validate = false) {
  if (process.platform !== "win32") throw Error("Windows required");
  const text = message.slice(0, 240);
  const split = text.indexOf("\n");
  const title = split === -1 ? text : text.slice(0, split);
  const body = split === -1 ? "" : text.slice(split + 1);
  return run(
    join(
      process.env.SystemRoot!,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-STA", "-Command", script],
    {
      windowsHide: true,
      timeout: 30000,
      env: {
        ...process.env,
        STORAGE_TITLE: title,
        STORAGE_BODY: body,
        STORAGE_LOGO: fileURLToPath(new URL("./icon.png", import.meta.url)),
        STORAGE_VALIDATE: validate ? "1" : "0",
      },
    },
  );
}

export function scheduler(
  lib: Library,
  notify: (message: string) => Promise<unknown> = windowsAlert,
) {
  let active: Promise<void> | undefined,
    failedUntil = 0,
    error: string | null = null,
    stopped = false;
  async function deliver() {
    const due = await lib.pendingReminders(Date.now());
    if (!due.length) {
      error = null;
      return;
    }
    const ru = due[0].language === "ru";
    const message =
      due.length === 1
        ? due[0].name
        : (ru ? "Напоминания" : "Reminders") +
          " (" +
          due.length +
          ")\n" +
          due
            .slice(0, 3)
            .map((r) => "• " + r.name)
            .join("\n");
    await notify(
      (await lib.privateAlerts())
        ? ru
          ? "Откройте Storage, чтобы посмотреть напоминания"
          : "Open Storage to view your reminders"
        : message,
    );
    await lib.recordReminders(due);
    error = null;
  }
  function tick() {
    if (!active && !stopped && Date.now() >= failedUntil)
      active = deliver()
        .catch((e) => {
          error = e.code || "Delivery failed";
          failedUntil = Date.now() + 60000;
        })
        .finally(() => {
          active = undefined;
        });
    return active;
  }
  const timer = setInterval(tick, 5000);
  return {
    tick,
    status: () => error,
    async stop() {
      stopped = true;
      clearInterval(timer);
      await active;
    },
  };
}
