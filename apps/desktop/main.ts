import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  session,
  shell,
} from "electron";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { home, connect, call } from "../../packages/client";
import type { Session, PanelWidths } from "../../packages/contracts";

const profile = createHash("sha256")
  .update(home.toLowerCase())
  .digest("hex")
  .slice(0, 16);
app.setName("Storage");
app.setAppUserModelId("Storage.Desktop");
app.setPath("userData", join(app.getPath("appData"), "Storage", profile));
const layout = join(app.getPath("userData"), "window.json");
let win: BrowserWindow | undefined,
  tray: Tray | undefined,
  backend: Session | undefined;
let widths: PanelWidths = {};
let stopping = false,
  quitting = false,
  dirty = false,
  ru = false;
function show() {
  if (!win || quitting) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
function refreshTray() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: ru ? "Открыть Storage" : "Open Storage", click: show },
      {
        label: ru ? "Настройки" : "Settings",
        click: () => {
          show();
          win?.webContents.send("storage:open-settings");
        },
      },
      { type: "separator" },
      {
        label: ru ? "Завершить работу" : "Quit Storage",
        click: () => app.quit(),
      },
    ]),
  );
}
function remember() {
  if (win && !win.isDestroyed()) {
    try {
      writeFileSync(
        layout,
        JSON.stringify({
          ...win.getNormalBounds(),
          widths,
          maximized: win.isMaximized(),
        }),
      );
    } catch (e) {
      console.warn(e);
    }
  }
}
function initialBounds() {
  try {
    const {
      width,
      height,
      maximized,
      widths: stored,
    } = JSON.parse(readFileSync(layout, "utf8"));
    if (stored && typeof stored === "object") widths = stored;
    if (Number.isInteger(width) && Number.isInteger(height))
      return { width, height, maximized: !!maximized };
  } catch {}
  return { width: 1360, height: 860, maximized: false };
}
async function start() {
  const script = join(__dirname, "storage.mjs");
  backend = await connect(script);
  const origin = backend.origin;
  const status = await call(backend, "ping");
  if (status.version !== 7)
    throw Error(
      "The previous Storage service is still running. Stop it before upgrading.",
    );
  const icon = nativeImage.createFromPath(join(__dirname, "icon.png"));
  const bounds = initialBounds();
  Menu.setApplicationMenu(null);
  const contents = session.defaultSession;
  contents.setPermissionRequestHandler((_c, _p, callback) => callback(false));
  contents.setPermissionCheckHandler(() => false);
  contents.webRequest.onBeforeSendHeaders((details, callback) => {
    const url = new URL(details.url);
    if (url.protocol === "http:" || url.protocol === "https:") {
      if (url.origin !== origin) return callback({ cancel: true });
      if (
        url.pathname === "/api" ||
        url.pathname === "/objects" ||
        url.pathname.startsWith("/preview/")
      ) {
        details.requestHeaders.Authorization = "Bearer " + backend!.key;
      }
    }
    callback({ requestHeaders: details.requestHeaders });
  });
  const window = (win = new BrowserWindow({
    show: false,
    width: bounds.width,
    height: bounds.height,
    minWidth: 840,
    minHeight: 600,
    backgroundColor: "#000000",
    icon,
    title: "Storage",
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#000000", symbolColor: "#d8d8dc", height: 40 },
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      sandbox: true,
      contextIsolation: true,
      webSecurity: true,
    },
  }));
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(origin + "/download/")) event.preventDefault();
  });
  window.webContents.on("will-attach-webview", (event) =>
    event.preventDefault(),
  );
  const loginOptions = {
    path: process.execPath,
    args: ["--hidden"],
    name: "Storage.Desktop",
  };
  ipcMain.handle("storage:open-external", async (event, href: unknown) => {
    if (
      event.senderFrame !== window.webContents.mainFrame ||
      typeof href !== "string"
    )
      throw Error("Invalid link. / Недопустимая ссылка.");
    const url = new URL(href);
    if (!["http:", "https:"].includes(url.protocol))
      throw Error("Invalid link. / Недопустимая ссылка.");
    await shell.openExternal(url.href);
  });
  ipcMain.handle("storage:settings", (e) => {
    if (e.senderFrame !== window.webContents.mainFrame)
      throw Error("Unknown window");
    return {
      widths,
      packaged: app.isPackaged,
      login:
        app.isPackaged && app.getLoginItemSettings(loginOptions).openAtLogin,
    };
  });
  ipcMain.handle("storage:login", (e, enabled) => {
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      !app.isPackaged ||
      typeof enabled !== "boolean"
    )
      throw Error("Unexpected login request");
    app.setLoginItemSettings({ ...loginOptions, openAtLogin: enabled });
    return app.getLoginItemSettings(loginOptions).openAtLogin;
  });
  ipcMain.on(
    "storage:resize",
    (e, side: keyof PanelWidths, value: number | null) => {
      if (
        e.senderFrame !== window.webContents.mainFrame ||
        (side !== "left" && side !== "right")
      )
        return;
      if (value === null) delete widths[side];
      else if (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 190 &&
        value <= 540
      )
        widths[side] = value;
      remember();
    },
  );
  ipcMain.on("storage:editing", (e, value) => {
    if (
      e.senderFrame === window.webContents.mainFrame &&
      typeof value === "boolean"
    )
      dirty = value;
  });
  ipcMain.on("storage:language", (e, value) => {
    if (e.senderFrame === window.webContents.mainFrame) {
      ru = value === "ru";
      refreshTray();
    }
  });
  window.on("close", (e) => {
    remember();
    if (!quitting) {
      e.preventDefault();
      window.hide();
    }
  });
  window.on("closed", () => {
    win = undefined;
  });
  tray = new Tray(icon.resize({ width: 24, height: 24 }));
  tray.setToolTip("Storage");
  tray.on("click", show);
  refreshTray();
  if (bounds.maximized) window.maximize();
  await window.loadURL(origin + "/");
  if (!process.argv.includes("--hidden")) show();
}
app.on("before-quit", (e) => {
  if (quitting) return;
  if (stopping) {
    e.preventDefault();
    return;
  }
  if (
    win &&
    dirty &&
    dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: ru
        ? ["Продолжить редактирование", "Выйти без сохранения"]
        : ["Keep editing", "Discard and quit"],
      defaultId: 0,
      cancelId: 0,
      message: ru ? "Открыта форма редактирования" : "An editor is still open",
    }) !== 1
  ) {
    e.preventDefault();
    show();
    return;
  }
  remember();
  if (backend) {
    e.preventDefault();
    stopping = true;
    win?.setEnabled(false);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    fetch(backend.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + backend.key },
      body: JSON.stringify({ op: "stop" }),
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error(await r.text());
        quitting = true;
        tray?.destroy();
        app.quit();
      })
      .catch((e) => {
        if (e.cause?.code === "ECONNREFUSED") {
          quitting = true;
          tray?.destroy();
          app.quit();
          return;
        }
        stopping = false;
        win?.setEnabled(true);
        show();
        dialog.showErrorBox(
          "Storage",
          (ru
            ? "Не удалось завершить работу. Сохраните изменения и повторите попытку."
            : "Could not quit. Save your work and retry.") +
            "\n" +
            String(e),
        );
      })
      .finally(() => clearTimeout(timeout));
  }
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", show);
  app.on("activate", show);
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      console.error(e);
      dialog.showErrorBox("Storage", String(e));
      app.exit(1);
    });
}
