import { Copy, FolderOpen, HardDrive } from "lucide-react";
import { useState } from "react";
import type { Language, Snapshot } from "../../../../packages/contracts";
import { words } from "../../lib/data";
import type { useDesktop } from "../../components/desktop";

function McpConfig({ config, ru }: { config: string; ru: boolean }) {
  const [result, setResult] = useState<"copied" | "failed">();
  return (
    <>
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
      <small>
        {ru
          ? "MCP может читать и добавлять карточки, выгружать вложения. STORAGE_WORKSPACE имеет приоритет над выбранной папкой."
          : "MCP can read and add cards and export attachments. STORAGE_WORKSPACE overrides this folder."}
      </small>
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
    </>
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
    "settings" | "chooseWorkspace"
  >;
  inboxInfo: Snapshot["inbox"];
  busy: boolean;
  openInbox: () => void;
  resetDemo: () => void;
}) {
  const ru = lang === "ru";
  const t = words[lang];
  const [libraryError, setLibraryError] = useState(false);
  const [workspaceError, setWorkspaceError] = useState(false);

  async function workspace(reset: boolean) {
    setWorkspaceError(false);
    try {
      await desktop.chooseWorkspace(reset);
    } catch {
      setWorkspaceError(true);
    }
  }

  return (
    <>
      <h4>
        <HardDrive />
        {live ? "PostgreSQL · PGlite" : t[17]}
      </h4>
      {live ? (
        <>
          <p>
            {lang === "en"
              ? "Local library · Shared with CLI and MCP"
              : "Локальная библиотека · Общая с CLI и MCP"}
          </p>
          {desktop.settings?.libraryPath && (
            <>
              <small style={{ overflowWrap: "anywhere" }}>
                {desktop.settings.libraryPath}
              </small>
              {desktop.settings.canSelectLibrary ? (
                [false, true].map((transfer) => (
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
                ))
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
          {desktop.settings?.mcpConfig && (
            <>
              <button onClick={() => workspace(false)}>
                <FolderOpen />
                {ru ? "Папка выгрузки MCP" : "MCP export folder"}
              </button>
              <small style={{ overflowWrap: "anywhere" }}>
                {desktop.settings.workspace ||
                  (ru ? "Рабочая папка процесса MCP" : "MCP working directory")}
              </small>
              {desktop.settings.workspace && (
                <button onClick={() => workspace(true)}>
                  {ru ? "Сбросить папку MCP" : "Reset MCP folder"}
                </button>
              )}
              {workspaceError && (
                <p role="alert">
                  {ru
                    ? "Выберите доступную папку вне библиотеки."
                    : "Choose an accessible folder outside the library."}
                </p>
              )}
              <McpConfig config={desktop.settings.mcpConfig} ru={ru} />
            </>
          )}
          {inboxInfo ? (
            <>
              <button onClick={openInbox}>
                <FolderOpen />
                {lang === "en"
                  ? "Open Inbox in Explorer"
                  : "Открыть входящие в Проводнике"}
              </button>
              <small style={{ overflowWrap: "anywhere" }}>
                {inboxInfo.path}
              </small>
              <small>
                {lang === "en"
                  ? "Files placed here are copied while Storage is running. Originals stay in place."
                  : "Пока Storage запущен, файлы из этой папки копируются в библиотеку. Оригиналы остаются на месте."}
              </small>
              {inboxInfo.error && <p role="alert">{inboxInfo.error}</p>}
            </>
          ) : (
            <p>
              {lang === "en"
                ? "Previous service running. Close Storage for 15 minutes to update."
                : "Запущена старая версия. Закройте Storage на 15 минут для обновления."}
            </p>
          )}
        </>
      ) : (
        <>
          <p>{t[38]}</p>
          <button onClick={resetDemo}>{t[39]}</button>
        </>
      )}
    </>
  );
}
