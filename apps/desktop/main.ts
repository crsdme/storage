import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  nativeImage,
  session,
} from "electron";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { home, connect, call } from "../../packages/client";
import { selectLibrary } from "../../packages/client/location";
import type { Session } from "../../packages/contracts";
import { registerDesktopIpc, type DesktopState } from "./ipc";
import { installDownloadedUpdate } from "./updates";
import { createQuickCapture } from "./quick-capture";

const profile = createHash("sha256")
  .update(home.toLowerCase())
  .digest("hex")
  .slice(0, 16);
app.setName("Storage");
app.setAppUserModelId("Storage.Desktop");
app.commandLine.appendSwitch("disable-http-cache");
app.setPath("userData", join(app.getPath("appData"), "Storage", profile));
const layout = join(app.getPath("userData"), "window.json");
let win: BrowserWindow | undefined,
  tray: Tray | undefined,
  backend: Session | undefined,
  quickCapture: ReturnType<typeof createQuickCapture> | undefined;
let quitting = false;
const headless = process.env.STORAGE_HEADLESS === "1";
const state: DesktopState = {
  widths: {},
  stopping: false,
  dirty: false,
  ru: false,
};

function show() {
  if (!win || quitting) return;
  if (headless) {
    win.showInactive();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
function triggerQuickCapture() {
  if (!win || quitting) return;
  show();
  win.webContents.send("storage:quick-capture");
}
function refreshTray() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: state.ru ? "Открыть Storage" : "Open Storage", click: show },
      {
        label: state.ru
          ? "Быстрый захват (Ctrl+Alt+N)"
          : "Quick Capture (Ctrl+Alt+N)",
        click: triggerQuickCapture,
      },
      {
        label: state.ru ? "Настройки" : "Settings",
        click: () => {
          show();
          win?.webContents.send("storage:open-settings");
        },
      },
      { type: "separator" },
      {
        label: state.ru ? "Завершить работу" : "Quit Storage",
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
          widths: state.widths,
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
    if (stored && typeof stored === "object") state.widths = stored;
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
        url.pathname.startsWith("/objects/") ||
        url.pathname.startsWith("/preview/")
      ) {
        details.requestHeaders.Authorization = "Bearer " + backend!.key;
      }
    }
    callback({ requestHeaders: details.requestHeaders });
  });
  const window = (win = new BrowserWindow({
    show: false,
    ...(headless
      ? {
          x: -32000,
          y: -32000,
          skipTaskbar: true,
          paintWhenInitiallyHidden: true,
        }
      : {}),
    width: bounds.width,
    height: bounds.height,
    minWidth: 840,
    minHeight: 600,
    backgroundColor: "#000000",
    icon,
    title: "Storage",
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#00000000", symbolColor: "#d8d8dc", height: 40 },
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
  window.webContents.on("context-menu", (_event, params) => {
    if (params.mediaType !== "image") return;
    Menu.buildFromTemplate([
      {
        label: state.ru ? "Копировать изображение" : "Copy image",
        click: () => window.webContents.copyImageAt(params.x, params.y),
      },
    ]).popup({ window });
  });
  quickCapture = createQuickCapture(triggerQuickCapture, headless);
  registerDesktopIpc(
    window,
    script,
    state,
    remember,
    refreshTray,
    () => backend,
    quickCapture,
  );
  window.on("close", (e) => {
    remember();
    if (!quitting) {
      e.preventDefault();
      window.hide();
    }
  });
  window.on("hide", () => {
    if (!window.isDestroyed())
      window.webContents.send("storage:trim-memory");
    void session.defaultSession.clearCache().catch(() => {});
  });
  window.on("closed", () => {
    win = undefined;
  });
  if (!headless) {
    tray = new Tray(icon.resize({ width: 24, height: 24 }));
    tray.setToolTip("Storage");
    tray.on("click", show);
    refreshTray();
  }
  if (bounds.maximized && !headless) window.maximize();
  await window.loadURL(origin + "/");
  if (!process.argv.includes("--hidden")) show();
}
function finishQuit() {
  if (state.installUpdate) {
    quitting = true;
    tray?.destroy();
    installDownloadedUpdate();
    return;
  }
  if (state.nextLibrary) {
    try {
      selectLibrary(state.nextLibrary.path);
      app.relaunch();
    } catch (error) {
      dialog.showErrorBox(
        "Storage",
        (state.ru
          ? "Не удалось переключить библиотеку. "
          : "Could not switch libraries. ") + String(error),
      );
    }
  }
  quitting = true;
  tray?.destroy();
  app.quit();
}
app.on("before-quit", (e) => {
  if (quitting) return;
  if (state.stopping) {
    e.preventDefault();
    return;
  }
  if (
    win &&
    state.dirty &&
    dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: state.ru
        ? ["Продолжить редактирование", "Выйти без сохранения"]
        : ["Keep editing", "Discard and quit"],
      defaultId: 0,
      cancelId: 0,
      message: state.ru ? "Открыта форма редактирования" : "An editor is still open",
    }) !== 1
  ) {
    e.preventDefault();
    state.nextLibrary = undefined;
    state.installUpdate = undefined;
    show();
    return;
  }
  remember();
  if (backend) {
    e.preventDefault();
    state.stopping = true;
    win?.setEnabled(false);
    const controller = new AbortController();
    const transfer = state.nextLibrary?.transfer;
    if (transfer) win?.setProgressBar(2);
    const timeout = transfer
      ? undefined
      : setTimeout(() => controller.abort(), 60000);
    fetch(backend.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + backend.key },
      body: JSON.stringify(
        transfer
          ? { op: "transferLibrary", arg: { dest: state.nextLibrary!.path } }
          : { op: "stop" },
      ),
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error(await r.text());
        finishQuit();
      })
      .catch((e) => {
        if (!transfer && e.cause?.code === "ECONNREFUSED") {
          finishQuit();
          return;
        }
        state.stopping = false;
        win?.setProgressBar(-1);
        state.nextLibrary = undefined;
        state.installUpdate = undefined;
        win?.setEnabled(true);
        show();
        dialog.showErrorBox(
          "Storage",
          (transfer
            ? state.ru
              ? "Перенос не завершён. Проверьте свободное место и выберите папку вне библиотеки без подпапки Storage Library."
              : "Transfer failed. Check free space and choose a folder outside the library without a Storage Library subfolder."
            : state.ru
              ? "Не удалось завершить работу. Сохраните изменения и повторите попытку."
              : "Could not quit. Save your work and retry.") +
            "\n" +
            String(e),
        );
      })
      .finally(() => clearTimeout(timeout));
  }
});
app.on("will-quit", () => {
  quickCapture?.dispose();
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
