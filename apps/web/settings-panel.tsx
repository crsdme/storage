import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Keyboard,
  Palette,
  SlidersHorizontal,
} from "lucide-react";
import type { Language, Preferences, Snapshot } from "../../packages/contracts";
import { words } from "./data";
import type { useDesktop } from "./desktop";
import { Choice } from "./inputs";

export type SettingsPage = "general" | "look" | "storage" | "shortcuts";

export function SettingsPanel({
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
  busy,
  close,
  setLanguage,
  openInbox,
  resetDemo,
}: {
  lang: Language;
  prefs: Preferences;
  toggle: (key: keyof Preferences) => void;
  settingsPage: SettingsPage;
  choosePage: (page: SettingsPage) => void;
  live: boolean;
  desktop: Pick<ReturnType<typeof useDesktop>, "settings" | "setLogin">;
  inboxInfo: Snapshot["inbox"];
  reminderLabel: string;
  paletteLabel: string;
  busy: boolean;
  close: () => void;
  setLanguage: (language: Language) => void;
  openInbox: () => void;
  resetDemo: () => void;
}) {
  const ru = lang === "ru";
  const t = words[lang];
  const tabs = [
    ["general", t[16], SlidersHorizontal],
    ["look", ru ? "Вид" : "Appearance", Palette],
    ["storage", ru ? "Хранилище" : "Storage", HardDrive],
    ["shortcuts", ru ? "Клавиши" : "Shortcuts", Keyboard],
  ] as const;
  const headings: Record<SettingsPage, string> = {
    general: ru ? "Основные настройки" : "General settings",
    look: ru ? "Внешний вид" : "Customize appearance",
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
                  onChange={(e) =>
                    desktop
                      .setLogin(e.target.checked)
                      .catch((err) => alert(err.message))
                  }
                />
              </label>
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
        ) : settingsPage === "shortcuts" ? (
          <div className="shortcuts">
            {[
              [paletteLabel, "Ctrl K"],
              [t[30], "Ctrl F"],
              [t[35], "Ctrl N"],
              [t[61], "Ctrl B"],
              [t[7], "Ctrl ,"],
              [ru ? "Сохранить быстрый ввод" : "Save quick entry", "Enter"],
              [ru ? "Открыть в редакторе" : "Expand quick entry", "Ctrl Enter"],
              [t[44], "Esc"],
            ].map(([label, keys]) => (
              <div key={keys}>
                <span>{label}</span>
                <kbd>{keys}</kbd>
              </div>
            ))}
          </div>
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
