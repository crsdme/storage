import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  ipcMain,
  screen,
} from "electron";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Attachment, Session } from "../../packages/contracts";
import { IPC } from "../../packages/contracts";
import { snapHtml } from "./snap-html";

export type SnapOpenDraft = {
  text?: string;
  kind?: "note" | "task";
  files?: Attachment[];
};

type SnapPayload = {
  text?: string;
  kind?: "note" | "task";
  attachClipboardImage?: boolean;
  attachCapturedScreen?: boolean;
};

export function createSnapWindow(
  getSession: () => Session | undefined,
  getRu: () => boolean,
  onOpenMain: (draft?: SnapOpenDraft) => void,
) {
  let snapWin: BrowserWindow | undefined;
  let lastRu: boolean | undefined;
  let capturedScreenPng: Buffer | null = null;
  let capturing = false;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  function writeSnapFile(ru: boolean) {
    const file = join(app.getPath("userData"), "snap.html");
    writeFileSync(file, snapHtml(ru), "utf8");
    return file;
  }

  function hideAnimated() {
    if (!snapWin || snapWin.isDestroyed() || !snapWin.isVisible()) return;
    if (hideTimer) clearTimeout(hideTimer);
    snapWin.webContents.send(IPC.snapClosing);
    hideTimer = setTimeout(() => {
      hideTimer = undefined;
      if (snapWin && !snapWin.isDestroyed()) snapWin.hide();
    }, 120);
  }

  async function uploadPendingFiles(
    session: Session,
    payload?: SnapPayload,
  ): Promise<Attachment[]> {
    const files: Attachment[] = [];
    if (payload?.attachCapturedScreen && capturedScreenPng) {
      const up = await fetch(session.origin + "/objects", {
        method: "PUT",
        headers: { Authorization: "Bearer " + session.key },
        body: new Uint8Array(capturedScreenPng),
      });
      if (!up.ok) throw Error(await up.text());
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const name = `screen-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
      files.push({ name, ...(await up.json()) } as Attachment);
      capturedScreenPng = null;
    } else if (payload?.attachClipboardImage) {
      const items = await clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith("image/"));
        if (!imgType) continue;
        const blob = (await item.getType(imgType)) as Blob;
        const bytes = Buffer.from(await blob.arrayBuffer());
        if (!bytes.byteLength) continue;
        const up = await fetch(session.origin + "/objects", {
          method: "PUT",
          headers: { Authorization: "Bearer " + session.key },
          body: bytes,
        });
        if (!up.ok) throw Error(await up.text());
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, "0");
        const ext = imgType.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const name = `screenshot-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.${ext}`;
        files.push({ name, ...(await up.json()) } as Attachment);
        break;
      }
    }
    return files;
  }

  function ensure(): BrowserWindow {
    const ru = getRu();
    if (snapWin && !snapWin.isDestroyed()) {
      if (lastRu !== ru) {
        lastRu = ru;
        void snapWin.loadFile(writeSnapFile(ru));
      }
      return snapWin;
    }
    lastRu = ru;
    const win = (snapWin = new BrowserWindow({
      width: 560,
      height: 132,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      webPreferences: {
        preload: join(__dirname, "preload.cjs"),
        nodeIntegration: false,
        sandbox: true,
        contextIsolation: true,
      },
    }));
    win.setContentProtection(true);
    win.on("blur", () => {
      setTimeout(() => {
        if (!capturing && !win.isDestroyed() && !win.isFocused())
          hideAnimated();
      }, 120);
    });
    win.on("closed", () => {
      snapWin = undefined;
    });
    void win.loadFile(writeSnapFile(ru));
    return win;
  }

  ipcMain.handle(IPC.snapClose, (e) => {
    if (snapWin && e.sender === snapWin.webContents) hideAnimated();
  });
  ipcMain.handle(IPC.snapOpenMain, async (e, payload?: SnapPayload) => {
    if (snapWin && e.sender !== snapWin.webContents)
      throw Error("Unknown window");
    const text = String(payload?.text ?? "").trim();
    const kind = payload?.kind === "task" ? "task" : "note";
    const session = getSession();
    let files: Attachment[] = [];
    if (session && (payload?.attachCapturedScreen || payload?.attachClipboardImage)) {
      try {
        files = await uploadPendingFiles(session, payload);
      } catch {}
    }
    hideAnimated();
    onOpenMain(text || files.length ? { text, kind, files } : undefined);
  });
  ipcMain.handle(IPC.snapCapture, async (e) => {
    if (!snapWin || e.sender !== snapWin.webContents)
      throw Error("Unknown window");
    capturing = true;
    try {
      const cursor = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(cursor);
      const { width, height } = display.size;
      const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: {
          width: Math.min(1920, width),
          height: Math.min(1080, height),
        },
      });
      const match =
        sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
      if (!match || match.thumbnail.isEmpty()) return false;
      capturedScreenPng = match.thumbnail.toPNG();
      return true;
    } finally {
      capturing = false;
    }
  });
  ipcMain.handle(IPC.snapSubmit, async (e, payload: SnapPayload) => {
    if (!snapWin || e.sender !== snapWin.webContents)
      throw Error("Unknown window");
    const session = getSession();
    if (!session) throw Error("Storage is not ready");
    const text = String(payload?.text ?? "").trim();
    const kind = payload?.kind === "task" ? "task" : "note";
    const files = await uploadPendingFiles(session, payload);
    const name = text || (typeof files[0]?.name === "string" ? files[0].name : "");
    if (!name) throw Error("Empty capture");
    const syncRes = await fetch(session.origin + "/api", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ op: "sync", arg: {} }),
    });
    if (!syncRes.ok) throw Error(await syncRes.text());
    const { rev } = (await syncRes.json()) as { rev: number };
    const putRes = await fetch(session.origin + "/api", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        op: "put",
        arg: {
          rev,
          item: {
            id: randomUUID(),
            name,
            body: "",
            author: "You",
            folder: "inbox",
            type: files.length && !text ? 33 : kind === "task" ? 31 : 32,
            due: "",
            files,
          },
        },
      }),
    });
    if (!putRes.ok) throw Error(await putRes.text());
    hideAnimated();
  });

  return {
    toggle() {
      const win = ensure();
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = undefined;
      }
      if (win.isVisible()) {
        hideAnimated();
        return;
      }
      const cursor = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(cursor);
      const { x, y, width, height } = display.workArea;
      win.setPosition(
        Math.round(x + (width - 560) / 2),
        Math.round(y + Math.min(180, height * 0.22)),
      );
      win.show();
      win.focus();
      win.webContents.send(IPC.snapShown);
    },
    dispose() {
      if (hideTimer) clearTimeout(hideTimer);
      if (snapWin && !snapWin.isDestroyed()) snapWin.destroy();
      snapWin = undefined;
    },
  };
}
