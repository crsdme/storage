import { msg } from "../../locales";
import { Copy, Folder, FolderOpen, HardDrive, Inbox, Plug, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { Language, Snapshot } from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { api } from "../../lib/api";
import { getMessages } from "../../lib/data";
import { getDefaultFileFolder, setDefaultFileFolder } from "../../lib/ui-state";
import type { useDesktop } from "../../components/desktop";
import { FolderPicker } from "./folder-picker";
import { SettingsAutoBackup } from "./settings-auto-backup";
import { SettingsBackup } from "./settings-backup";
import { SettingsFileExport } from "./settings-file-export";
import { SettingsIntegrity } from "./settings-integrity";

function McpSection({
  config,
  workspace,
  ru,
  onChoose,
  error,
}: {
  config: string;
  workspace?: string | null;
  ru: boolean;
  onChoose: (reset: boolean) => void;
  error: boolean;
}) {
  const [result, setResult] = useState<"copied" | "failed">();
  return (
    <section className="settingCard">
      <div className="settingCardHead">
        <h4>
          <Plug />
          MCP
        </h4>
        <small>
          {msg(ru).settingsMcpCanReadAnd}
        </small>
      </div>
      <div className="settingPath">
        {workspace ||
          (msg(ru).settingsMcpWorkingDirectory)}
      </div>
      <div className="settingCardActions">
        <button onClick={() => onChoose(false)}>
          <FolderOpen />
          {msg(ru).settingsMcpExportFolder}
        </button>
        {workspace && (
          <button onClick={() => onChoose(true)}>
            {msg(ru).settingsResetMcpFolder}
          </button>
        )}
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(config);
              setResult("copied");
            } catch {
              setResult("failed");
            }
          }}
        >
          <Copy />
          {msg(ru).settingsCopyMcpConfiguration}
        </button>
      </div>
      {error && (
        <p role="alert">
          {msg(ru).fileExportError}
        </p>
      )}
      {result === "copied" && (
        <small role="status">{msg(ru).settingsJsonCopied}</small>
      )}
      {result === "failed" && (
        <p role="alert">
          {msg(ru).settingsCopyFailedRunStorage}
        </p>
      )}
    </section>
  );
}

export function SettingsStorage({
  lang,
  live,
  desktop,
  inboxInfo,
  busy,
  openInbox,
  resetDemo,
}: {
  lang: Language;
  live: boolean;
  desktop: Pick<
    ReturnType<typeof useDesktop>,
    | "settings"
    | "chooseWorkspace"
    | "chooseFileExportDir"
    | "chooseAutoBackupDir"
    | "setAutoBackup"
    | "runAutoBackupNow"
  >;
  inboxInfo: Snapshot["inbox"];
  busy: boolean;
  openInbox: () => void;
  resetDemo: () => void;
}) {
  const { db, applyRemote } = useLibrary();
  const ru = lang === "ru";
  const m = getMessages(lang);
  const [libraryError, setLibraryError] = useState(false);
  const [workspaceError, setWorkspaceError] = useState(false);
  const [inboxError, setInboxError] = useState("");
  const [inboxBusy, setInboxBusy] = useState(false);
  const [defaultFolder, setDefaultFolder] = useState(getDefaultFileFolder);

  async function updateInboxDir(nextPath: string | null) {
    setInboxBusy(true);
    setInboxError("");
    try {
      const res = await api("setInboxDir", { path: nextPath });
      if (res.inbox) applyRemote({ inbox: res.inbox } as never);
    } catch (e) {
      setInboxError(String((e as Error).message || e));
    } finally {
      setInboxBusy(false);
    }
  }

  async function workspace(reset: boolean) {
    setWorkspaceError(false);
    try {
      await desktop.chooseWorkspace(reset);
    } catch {
      setWorkspaceError(true);
    }
  }

  if (!live) {
    return (
      <div className="settingStack">
        <section className="settingCard">
          <div className="settingCardHead">
            <h4>
              <HardDrive />
              {m.localPrototype}
            </h4>
            <small>{m.demoNotice}</small>
          </div>
          <div className="settingCardActions">
            <button onClick={resetDemo}>{m.resetDemo}</button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="settingStack">
      <section className="settingCard">
        <div className="settingCardHead">
          <h4>
            <HardDrive />
            PostgreSQL · PGlite
          </h4>
          <small>{m.localLibraryShared}</small>
        </div>
        {desktop.settings?.libraryPath && (
          <>
            <div className="settingPath">{desktop.settings.libraryPath}</div>
            {desktop.settings.canSelectLibrary ? (
              <div className="settingCardActions">
                {[false, true].map((transfer) => (
                  <button
                    key={String(transfer)}
                    disabled={busy}
                    onClick={async () => {
                      setLibraryError(false);
                      try {
                        await window.storageDesktop!.chooseLibrary(transfer);
                      } catch {
                        setLibraryError(true);
                      }
                    }}
                  >
                    <FolderOpen />
                    {transfer
                      ? msg(ru).settingsMoveLibrary
                      : msg(ru).settingsOpenAnotherLibrary}
                  </button>
                ))}
              </div>
            ) : (
              <small>
                {msg(ru).settingsPathSetByStorage}
              </small>
            )}
            {libraryError && (
              <p role="alert">
                {msg(ru).settingsChooseAnAccessibleStorage}
              </p>
            )}
          </>
        )}
      </section>

      <SettingsBackup lang={lang} busy={busy} />
      <SettingsAutoBackup
        lang={lang}
        busy={busy}
        config={desktop.settings?.autoBackup}
        onChooseDir={desktop.chooseAutoBackupDir}
        onUpdate={desktop.setAutoBackup}
        onRunNow={desktop.runAutoBackupNow}
      />
      <SettingsIntegrity lang={lang} busy={busy} />
      <SettingsFileExport lang={lang} desktop={desktop} busy={busy} />

      {desktop.settings?.mcpConfig && (
        <McpSection
          config={desktop.settings.mcpConfig}
          workspace={desktop.settings.workspace}
          ru={ru}
          onChoose={(reset) => void workspace(reset)}
          error={workspaceError}
        />
      )}

      <section className="settingCard">
        <div className="settingCardHead">
          <h4>
            <Inbox />
            {msg(ru).settingsInboxFolder}
          </h4>
          {inboxInfo ? (
            <small>{m.inboxFolderCopyHint}</small>
          ) : (
            <small>{m.olderVersionRunning}</small>
          )}
        </div>
        {inboxInfo && (
          <>
            <div className="settingPath">{inboxInfo.path}</div>
            <div className="settingCardActions">
              <button onClick={openInbox}>
                <FolderOpen />
                {m.openInboxExplorer}
              </button>
              {window.storageDesktop && (
                <button
                  disabled={inboxBusy}
                  onClick={async () => {
                    const picked =
                      await window.storageDesktop!.chooseInboxDir();
                    if (picked) await updateInboxDir(picked);
                  }}
                >
                  {msg(ru).settingsChooseFolder}
                </button>
              )}
              {inboxInfo.custom && (
                <button
                  disabled={inboxBusy}
                  onClick={() => void updateInboxDir(null)}
                >
                  <RotateCcw />
                  {msg(ru).settingsReset}
                </button>
              )}
            </div>
            {(inboxError || inboxInfo.error) && (
              <p role="alert">{inboxError || inboxInfo.error}</p>
            )}
          </>
        )}
      </section>

      <section className="settingCard">
        <div className="settingCardHead">
          <h4>
            <Folder />
            {msg(ru).settingsDefaultFolderForCard}
          </h4>
          <small>
            {msg(ru).settingsFilesAndPhotosAttached}
          </small>
        </div>
        <div className="prop">
          <span>{msg(ru).settingsDefaultFolder}</span>
          <FolderPicker
            folders={db.fileLayout?.folders ?? []}
            value={defaultFolder}
            ru={ru}
            onChange={(val) => {
              setDefaultFolder(val);
              setDefaultFileFolder(val);
            }}
          />
        </div>
      </section>
    </div>
  );
}
