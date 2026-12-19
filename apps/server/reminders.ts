import type { Library } from "./library";
import type {
  Session,
  Archive,
  Reminder,
  Card,
} from "../../packages/contracts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

const run = promisify(execFile);
// User text travels as data, never as PowerShell source.
const script = String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$icon=New-Object System.Windows.Forms.NotifyIcon
try {
  $icon.Icon=[System.Drawing.SystemIcons]::Information
  $icon.Text='Storage'
  $icon.Visible=$true
  $icon.ShowBalloonTip(10000,'Storage',$env:STORAGE_MESSAGE,[System.Windows.Forms.ToolTipIcon]::Info)
  Start-Sleep -Seconds 12
} finally {
  $icon.Visible=$false
  $icon.Dispose()
}`;
export async function windowsAlert(message: string) {
  if (process.platform !== "win32") throw Error("Windows required");
  await run(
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
      env: { ...process.env, STORAGE_MESSAGE: message.slice(0, 240) },
    },
  );
}

export function scheduler(lib: Library, notify = windowsAlert) {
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
            .map((r) => r.name)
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
