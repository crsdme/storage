/**
 * Single source of truth for all Electron IPC channel names between
 * main process (`apps/desktop/`) and preload/renderer (`preload.ts`).
 */
export const IPC = {
  // Invoke (request -> response)
  update: "storage:update",
  settings: "storage:settings",
  chooseLibrary: "storage:choose-library",
  workspace: "storage:workspace",
  fileExportDir: "storage:file-export-dir",
  inboxDir: "storage:inbox-dir",
  fileExportRun: "storage:file-export-run",
  backup: "storage:backup",
  autoBackupDir: "storage:auto-backup-dir",
  autoBackupSet: "storage:auto-backup-set",
  autoBackupRun: "storage:auto-backup-run",
  checkLibrary: "storage:check-library",
  login: "storage:login",
  quickCapture: "storage:quick-capture",
  openExternal: "storage:open-external",
  openPath: "storage:open-path",
  chooseLocalPath: "storage:choose-local-path",
  copyImage: "storage:copy-image",

  // Send (renderer -> main, fire-and-forget)
  resize: "storage:resize",
  editing: "storage:editing",
  language: "storage:language",
  copyText: "storage:copy-text",
  notify: "storage:notify",

  // Events (main -> renderer)
  openSettings: "storage:open-settings",
  updateProgress: "storage:update-progress",
  trimMemory: "storage:trim-memory",

  // Snap window
  snapSubmit: "storage:snap-submit",
  snapCapture: "storage:snap-capture",
  snapClose: "storage:snap-close",
  snapOpenMain: "storage:snap-open-main",
  snapShown: "storage:snap-shown",
  snapClosing: "storage:snap-closing",
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

export type SnapBridge = {
  submit: (payload: unknown) => Promise<unknown>;
  captureScreen: () => Promise<unknown>;
  close: () => Promise<unknown>;
  openMain: (payload?: unknown) => Promise<unknown>;
  onShown: (cb: (data?: unknown) => void) => () => void;
  onClosing: (cb: () => void) => () => void;
};
