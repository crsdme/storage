import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Copy,
  FolderOpen,
  HardDrive,
  Keyboard,
  Palette,
  PanelLeft,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";
import type { Language, Preferences, Snapshot } from "../../packages/contracts";
import {
  sidebarSections,
  taskFields,
  type TaskField,
} from "../../packages/contracts";
import { words } from "./data";
import type { useDesktop } from "./desktop";
import { Choice } from "./inputs";
import { ShortcutSettings } from "./shortcuts";
import { Updates } from "./updates";
import type { Shortcuts } from "../../packages/contracts/shortcuts";

export type SettingsPage =
  "general" | "look" | "storage" | "shortcuts" | "sidebar";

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

export function SettingsPanel({
  sidebarLabels,
  lang,
  prefs,
  toggle,
  settingsPage,
  choosePage,
  live,
  desktop,
  inboxInfo,
  reminderLabel,
  paletteLabel,
  shortcuts,
  updateShortcuts,
  busy,
  close,
  setLanguage,
  openInbox,
  resetDemo,
}: {
  lang: Language;
  sidebarLabels: string[];
  prefs: Preferences;
  toggle: (key: keyof Preferences) => void;
  settingsPage: SettingsPage;
  choosePage: (page: SettingsPage) => void;
  live: boolean;
  desktop: Pick<
    ReturnType<typeof useDesktop>,
    | "settings"
    | "setLogin"
    | "chooseWorkspace"
    | "release"
    | "checking"
    | "checkUpdate"
  >;
  inboxInfo: Snapshot["inbox"];
  reminderLabel: string;
  paletteLabel: string;
  shortcuts: Shortcuts;
  updateShortcuts: (next: Shortcuts) => void;
  busy: boolean;
  close: () => void;
  setLanguage: (language: Language) => void;
  openInbox: () => void;
  resetDemo: () => void;
}) {
  const ru = lang === "ru";
  const [libraryError, setLibraryError] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [workspaceError, setWorkspaceError] = useState(false);
  async function workspace(reset: boolean) {
    setWorkspaceError(false);
    try {
      await desktop.chooseWorkspace(reset);
    } catch {
      setWorkspaceError(true);
    }
  }
  const t = words[lang];
  const fields: Record<TaskField, string> = {
    description: ru ? "Описание" : "Description",
    thumbnail: ru ? "Миниатюра" : "Thumbnail",
    folder: ru ? "Папка или тип" : "Folder or type",
    author: ru ? "Автор" : "Author",
    progress: ru ? "Прогресс шагов" : "Step progress",
    attachments: ru ? "Число вложений" : "Attachment count",
    due: ru ? "Срок" : "Due date",
    reminder: ru ? "Напоминание" : "Reminder",
    modified: ru ? "Время изменения" : "Modified time",
  };
  const tabs = [
    ["general", t[16], SlidersHorizontal],
    ["look", ru ? "Вид" : "Appearance", Palette],
    ["sidebar", ru ? "Боковая панель" : "Sidebar", PanelLeft],
    ["storage", ru ? "Хранилище" : "Storage", HardDrive],
    ["shortcuts", ru ? "Клавиши" : "Shortcuts", Keyboard],
  ] as const;
  const headings: Record<SettingsPage, string> = {
    general: ru ? "Основные настройки" : "General settings",
    look: ru ? "Внешний вид" : "Customize appearance",
    sidebar: ru ? "Разделы боковой панели" : "Sidebar sections",
    storage: ru ? "Локальная библиотека" : "Local library",
    shortcuts: ru ? "Сочетания клавиш" : "Keyboard shortcuts",
  };
  function option(key: keyof Preferences, label: string) {
    return (
      <label className="settingToggle">
        {label}
        <input
          type="checkbox"
          role="switch"
          checked={prefs[key]}
          onChange={() => toggle(key)}
        />
      </label>
    );
  }
  return (
    <div className="surface settings" role="region" aria-label={t[7]}>
      <header>
        <b>{t[7]}</b>
        <button title={t[44]} disabled={busy} onClick={close}>
          <ArrowLeft />
          {ru ? "К библиотеке" : "Back to library"}
        </button>
      </header>
      <div className="form">
        <h1>{t[7]}</h1>
        <div className="settingTabs">
          {tabs.map(([k, label, Icon]) => (
            <button
              key={k}
              className={settingsPage === k ? "active" : ""}
              onClick={() => choosePage(k)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <h2>{headings[settingsPage]}</h2>
        {settingsPage === "general" ? (
          <>
            {desktop.settings?.packaged && (
              <label className="settingToggle">
                {ru
                  ? "Запускать с Windows в трее"
                  : "Start in tray with Windows"}
                <input
                  type="checkbox"
                  role="switch"
                  checked={desktop.settings.login}
                  onChange={(e) => {
                    setLoginError("");
                    desktop
                      .setLogin(e.target.checked)
                      .catch((err) => setLoginError(err.message));
                  }}
                />
              </label>
            )}
            {loginError && <p role="alert">{loginError}</p>}
            {desktop.settings?.packaged && (
              <Updates desktop={desktop} ru={ru} />
            )}
            <div className="prop">
              <span>{t[15]}</span>
              <Choice
                label={t[15]}
                value={lang}
                options={[
                  ["en", "English"],
                  ["ru", "Русский"],
                ]}
                change={(code) => setLanguage(code as Language)}
              />
            </div>
            {live && (
              <>
                <h4>
                  <Bell />
                  {reminderLabel}
                </h4>
                {option(
                  "notifications",
                  ru ? "Уведомления Windows" : "Windows notifications",
                )}
                {option(
                  "privateAlerts",
                  ru
                    ? "Скрывать текст в уведомлениях"
                    : "Hide titles in notifications",
                )}
                <small>
                  {ru
                    ? "Закрытие окна сворачивает Storage в трей. Для напоминаний приложение должно работать."
                    : "Closing the window keeps Storage in the tray. Keep Storage running to receive reminders."}
                </small>
              </>
            )}
          </>
        ) : settingsPage === "sidebar" ? (
          <>
            <small>
              {ru
                ? "Скрытые разделы можно открыть через палитру команд."
                : "Hidden sections are still available in the command palette."}
            </small>
            <div className="sidebarOptions">
              {sidebarSections.map((key, i) => (
                <label className="settingToggle" key={key}>
                  {sidebarLabels[i]}
                  <input
                    type="checkbox"
                    role="switch"
                    checked={!prefs[`hide:${key}`]}
                    disabled={busy}
                    onChange={() => toggle(`hide:${key}`)}
                  />
                </label>
              ))}
            </div>
          </>
        ) : settingsPage === "shortcuts" ? (
          <ShortcutSettings
            lang={lang}
            paletteLabel={paletteLabel}
            shortcuts={shortcuts}
            update={updateShortcuts}
          />
        ) : settingsPage === "look" ? (
          <>
            <div className="lookPreview">
              {[false, true].map((graphite) => (
                <button
                  key={String(graphite)}
                  aria-pressed={prefs.graphite === graphite}
                  onClick={() => {
                    if (prefs.graphite !== graphite) void toggle("graphite");
                  }}
                >
                  <span className={graphite ? "previewGray" : "previewBlack"}>
                    <i />
                    <i />
                    <i />
                  </span>
                  {graphite
                    ? ru
                      ? "Графит"
                      : "Graphite"
                    : ru
                      ? "Чёрный"
                      : "Black"}
                  {prefs.graphite === graphite && <CheckCircle2 />}
                </button>
              ))}
            </div>
            {window.storageDesktop && (
              <small>
                {ru
                  ? "Перетащите границу панели. Двойной щелчок вернёт исходную ширину."
                  : "Drag a panel edge to resize. Double-click to reset."}
              </small>
            )}

            {option("motionless", ru ? "Уменьшить движение" : "Reduce motion")}
            {option("compact", ru ? "Компактные строки" : "Compact rows")}
            {option(
              "counts",
              ru ? "Счётчики в боковой панели" : "Sidebar counts",
            )}
            {option("wide", ru ? "Использовать всю ширину" : "Use full width")}
            <h4>{ru ? "Список задач" : "Task list"}</h4>
            <small>
              {ru
                ? "В открытой задаче все данные остаются видны."
                : "The details panel always shows the full task."}
            </small>
            <div className="sidebarOptions">
              {taskFields.map((key) => (
                <label className="settingToggle" key={key}>
                  {fields[key]}
                  <input
                    type="checkbox"
                    role="switch"
                    disabled={busy}
                    checked={!prefs[`hideTask:${key}`]}
                    onChange={() => toggle(`hideTask:${key}`)}
                  />
                </label>
              ))}
            </div>
          </>
        ) : (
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
                              await window.storageDesktop!.chooseLibrary(
                                transfer,
                              );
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
                        (ru
                          ? "Рабочая папка процесса MCP"
                          : "MCP working directory")}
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
        )}
      </div>
    </div>
  );
}
