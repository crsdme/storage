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
import {
  defaultLibrarySchema,
  IPC,
  type AppThemeConfig,
  type Attachment,
  type EntityTypeDefinition,
  type LibrarySchema,
  type Session,
} from "../../packages/contracts";
import { snapHtml } from "./snap-html";

export type SnapOpenDraft = {
  text?: string;
  kind?: "note" | "task";
  entityType?: string;
  files?: Attachment[];
};

type SnapPayload = {
  text?: string;
  kind?: "note" | "task";
  entityType?: string;
  attachClipboardImage?: boolean;
  attachCapturedScreen?: boolean;
};

const PRESET_ACCENT: Record<string, string> = {
  black: "#4d7cff",
  mono: "#ffffff",
  graphite: "#7c9cff",
  midnight: "#60a5fa",
  forest: "#34d399",
  espresso: "#f59e0b",
  light: "#2563eb",
};

function isLightHex(hex: string): boolean {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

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

  let lastEntityTypes: EntityTypeDefinition[] = [];

  async function loadSnapContext(ru: boolean) {
    const fallbackTypes = defaultLibrarySchema(ru ? "ru" : "en").entityTypes;
    const session = getSession();
    if (!session) {
      lastEntityTypes = fallbackTypes;
      return {
        entityTypes: fallbackTypes.map((et) => ({
          id: et.id,
          name: et.name,
          color: et.color || "",
          showCheckbox: Boolean(et.showCheckbox),
        })),
        accent: "#ffffff",
        primaryFg: "#09090b",
      };
    }
    try {
      const res = await fetch(session.origin + "/api", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ op: "sync", arg: {} }),
      });
      if (!res.ok) throw Error();
      const snap = (await res.json()) as {
        schema?: LibrarySchema;
        appTheme?: AppThemeConfig;
      };
      const types =
        snap.schema?.entityTypes?.length ? snap.schema.entityTypes : fallbackTypes;
      lastEntityTypes = types;
      const customAcc = snap.appTheme?.custom?.accent;
      const presetAcc = PRESET_ACCENT[snap.appTheme?.preset ?? "black"] ?? "#4d7cff";
      const accent =
        customAcc && /^#[0-9a-f]{6}$/i.test(customAcc) ? customAcc : presetAcc;
      const primaryFg = isLightHex(accent) ? "#09090b" : "#ffffff";
      return {
        entityTypes: types.map((et) => ({
          id: et.id,
          name: et.name,
          color: et.color || "",
          showCheckbox: Boolean(et.showCheckbox),
        })),
        accent,
        primaryFg,
      };
    } catch {
      lastEntityTypes = fallbackTypes;
      return {
        entityTypes: fallbackTypes.map((et) => ({
          id: et.id,
          name: et.name,
          color: et.color || "",
          showCheckbox: Boolean(et.showCheckbox),
        })),
        accent: "#ffffff",
        primaryFg: "#09090b",
      };
    }
  }

  function resolveCardType(
    entityType: string | undefined,
    kind: "note" | "task",
    filesLen: number,
    hasText: boolean,
  ): 31 | 32 | 33 {
    if (filesLen && !hasText) return 33;
    if (entityType === "file") return 33;
    if (entityType === "task") return 31;
    if (entityType === "note") return 32;
    const matched = lastEntityTypes.find((t) => t.id === entityType);
    if (matched?.showCheckbox) return 31;
    return kind === "task" ? 31 : 32;
  }

  ipcMain.handle(IPC.snapClose, (e) => {
    if (snapWin && e.sender === snapWin.webContents) hideAnimated();
  });
  ipcMain.handle(IPC.snapOpenMain, async (e, payload?: SnapPayload) => {
    if (snapWin && e.sender !== snapWin.webContents)
      throw Error("Unknown window");
    const text = String(payload?.text ?? "").trim();
    const entityType = payload?.entityType ? String(payload.entityType) : undefined;
    const kind =
      entityType === "task" || payload?.kind === "task" ? "task" : "note";
    const session = getSession();
    let files: Attachment[] = [];
    if (session && (payload?.attachCapturedScreen || payload?.attachClipboardImage)) {
      try {
        files = await uploadPendingFiles(session, payload);
      } catch {}
    }
    hideAnimated();
    onOpenMain(
      text || files.length ? { text, kind, entityType, files } : undefined,
    );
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
    const entityType = payload?.entityType ? String(payload.entityType) : undefined;
    const kind =
      entityType === "task" || payload?.kind === "task" ? "task" : "note";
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
    const cardType = resolveCardType(entityType, kind, files.length, Boolean(text));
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
            type: cardType,
            ...(entityType ? { entityType } : {}),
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
      void loadSnapContext(getRu()).then((ctx) => {
        if (snapWin && !snapWin.isDestroyed()) {
          snapWin.webContents.send(IPC.snapShown, ctx);
        }
      });
    },
    dispose() {
      if (hideTimer) clearTimeout(hideTimer);
      if (snapWin && !snapWin.isDestroyed()) snapWin.destroy();
      snapWin = undefined;
    },
  };
}
