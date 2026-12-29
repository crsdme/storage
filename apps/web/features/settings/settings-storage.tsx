import { Copy, Folder, FolderOpen, HardDrive, Inbox, Plug, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { Language, Snapshot } from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { api } from "../../lib/api";
import { words } from "../../lib/data";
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
          {ru
            ? "MCP может читать и добавлять карточки, выгружать вложения. STORAGE_WORKSPACE имеет приоритет над выбранной папкой."
            : "MCP can read and add cards and export attachments. STORAGE_WORKSPACE overrides this folder."}
        </small>
      </div>
      <div className="settingPath">
        {workspace ||
          (ru ? "Рабочая папка процесса MCP" : "MCP working directory")}
      </div>
      <div className="settingCardActions">
        <button onClick={() => onChoose(false)}>
          <FolderOpen />
          {ru ? "Папка выгрузки MCP" : "MCP export folder"}
        </button>
        {workspace && (
          <button onClick={() => onChoose(true)}>
            {ru ? "Сбросить папку MCP" : "Reset MCP folder"}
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
          {ru ? "Скопировать настройки MCP" : "Copy MCP configuration"}
        </button>
      </div>
      {error && (
        <p role="alert">
          {ru
            ? "Выберите доступную папку вне библиотеки."
            : "Choose an accessible folder outside the library."}
        </p>
      )}
      {result === "copied" && (
        <small role="status">{ru ? "JSON скопирован" : "JSON copied"}</small>
      )}
      {result === "failed" && (
        <p role="alert">
          {ru
            ? "Не удалось скопировать. Выполните storage mcp-config в терминале."
            : "Copy failed. Run storage mcp-config in a terminal."}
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
  const t = words[lang];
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
              {t[17]}
            </h4>
            <small>{t[38]}</small>
          </div>
          <div className="settingCardActions">
            <button onClick={resetDemo}>{t[39]}</button>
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
          <small>
            {lang === "en"
              ? "Local library · Shared with CLI and MCP"
              : "Локальная библиотека · Общая с CLI и MCP"}
          </small>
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
                      ? ru
                        ? "Перенести библиотеку"
                        : "Move library"
                      : ru
                        ? "Открыть другую библиотеку"
                        : "Open another library"}
                  </button>
                ))}
              </div>
            ) : (
              <small>
                {ru
                  ? "Путь задан через STORAGE_HOME"
                  : "Path set by STORAGE_HOME"}
              </small>
            )}
            {libraryError && (
              <p role="alert">
                {ru
                  ? "Выберите доступную папку библиотеки Storage с каталогами db и objects."
                  : "Choose an accessible Storage library folder containing db and objects."}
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
            {ru ? "Папка входящих" : "Inbox folder"}
          </h4>
          {inboxInfo ? (
            <small>
              {lang === "en"
                ? "Files placed here are copied while Storage is running. Originals stay in place."
                : "Пока Storage запущен, файлы из этой папки копируются в библиотеку. Оригиналы остаются на месте."}
            </small>
          ) : (
            <small>
              {lang === "en"
                ? "Previous service running. Close Storage for 15 minutes to update."
                : "Запущена старая версия. Закройте Storage на 15 минут для обновления."}
            </small>
          )}
        </div>
        {inboxInfo && (
          <>
            <div className="settingPath">{inboxInfo.path}</div>
            <div className="settingCardActions">
              <button onClick={openInbox}>
                <FolderOpen />
                {lang === "en"
                  ? "Open Inbox in Explorer"
                  : "Открыть входящие в Проводнике"}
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
                  {ru ? "Выбрать папку…" : "Choose folder…"}
                </button>
              )}
              {inboxInfo.custom && (
                <button
                  disabled={inboxBusy}
                  onClick={() => void updateInboxDir(null)}
                >
                  <RotateCcw />
                  {ru ? "По умолчанию" : "Reset"}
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
            {ru ? "Папка для вложений из карточек" : "Default folder for card attachments"}
          </h4>
          <small>
            {ru
              ? "Файлы и фото из заметок, задач и Snap будут отображаться в этой папке раздела «Файлы»."
              : "Files and photos attached to notes, tasks, and Snap will appear in this folder under Files."}
          </small>
        </div>
        <div className="prop">
          <span>{ru ? "Папка по умолчанию" : "Default folder"}</span>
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
