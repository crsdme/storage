import {
  AlignLeft, ArrowLeft, Bell, Bot, Calendar, CalendarDays, CheckCircle2, Clock,
  Columns3, Copy, Folder, HardDrive, History, Image, Images, Inbox, Keyboard,
  Layers, ListChecks, Palette, PanelLeft, Paperclip, SlidersHorizontal, SquareCheckBig,
  Star, Sun, Timer, Trash2, User, type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import type {
  Language,
  Preferences,
  SidebarSection,
  Snapshot,
} from "../../../../packages/contracts";
import {
  sidebarSections,
  taskFields,
  type TaskField,
} from "../../../../packages/contracts";
import { words } from "../../lib/data";
import type { useDesktop } from "../../components/desktop";
import { Choice } from "../../components/inputs";
import { ShortcutSettings } from "../../components/shortcuts";
import { Updates } from "../../components/updates";
import { SettingsStorage } from "./settings-storage";
import { SettingsAgents } from "./settings-agents";
import { SettingsSnap } from "./settings-snap";
import { SettingsSchema } from "./settings-schema";
import { getHideSmartLists, getHideTodaySummary, setHideSmartLists, setHideTodaySummary } from "../../lib/ui-state";
import { getMessages } from "../../locales";
import type { Shortcuts } from "../../../../packages/contracts/shortcuts";

export type SettingsPage =
  | "general"
  | "entities"
  | "look"
  | "storage"
  | "agents"
  | "shortcuts"
  | "sidebar";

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
    | "setQuickCapture"
    | "chooseWorkspace"
    | "chooseFileExportDir"
    | "chooseAutoBackupDir"
    | "setAutoBackup"
    | "runAutoBackupNow"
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
  const [loginError, setLoginError] = useState("");
  const [hideSmart, setHideSmart] = useState(getHideSmartLists);
  const [hideToday, setHideToday] = useState(getHideTodaySummary);
  const t = words[lang];
  const m = getMessages(lang);
  const fields: Record<TaskField, [string, LucideIcon]> = {
    description: [ru ? "Описание" : "Description", AlignLeft],
    thumbnail: [ru ? "Миниатюра" : "Thumbnail", Image],
    folder: [ru ? "Папка или тип" : "Folder or type", Folder],
    author: [ru ? "Автор" : "Author", User],
    progress: [ru ? "Прогресс шагов" : "Step progress", ListChecks],
    attachments: [ru ? "Число вложений" : "Attachment count", Paperclip],
    due: [ru ? "Срок" : "Due date", Calendar],
    reminder: [ru ? "Напоминание" : "Reminder", Bell],
    modified: [ru ? "Время изменения" : "Modified time", Clock],
  };
  const sectionIcons: Record<SidebarSection, LucideIcon> = {
    inbox: Inbox,
    today: Sun,
    stars: Star,
    tasks: SquareCheckBig,
    board: Columns3,
    calendar: CalendarDays,
    focus: Timer,
    files: Images,
    duplicates: Copy,
    activity: History,
    trash: Trash2,
  };
  const tabs = [
    ["general", t[16], SlidersHorizontal],
    ["entities", ru ? "Сущности" : "Entities", Layers],
    ["look", ru ? "Вид" : "Appearance", Palette],
    ["sidebar", ru ? "Боковая панель" : "Sidebar", PanelLeft],
    ["storage", ru ? "Хранилище" : "Storage", HardDrive],
    ["agents", m.agentsTab, Bot],
    ["shortcuts", ru ? "Клавиши" : "Shortcuts", Keyboard],
  ] as const;
  const headings: Record<SettingsPage, string> = {
    general: ru ? "Основные настройки" : "General settings",
    entities: ru ? "Типы сущностей и поля" : "Entity types & properties",
    look: ru ? "Внешний вид" : "Customize appearance",
    sidebar: ru ? "Разделы боковой панели" : "Sidebar sections",
    storage: ru ? "Локальная библиотека" : "Local library",
    agents: m.agentsHeading,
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
            {desktop.settings?.packaged && (
              <div className="updatesSection">
                <Updates desktop={desktop} ru={ru} />
              </div>
            )}
          </>
        ) : settingsPage === "entities" ? (
          <SettingsSchema lang={lang} live={live} busy={busy} />
        ) : settingsPage === "sidebar" ? (
          <>
            <small>
              {ru
                ? "Скрытые разделы можно открыть через палитру команд."
                : "Hidden sections are still available in the command palette."}
            </small>
            <div className="sidebarOptions">
              {sidebarSections.map((key, i) => {
                const Icon = sectionIcons[key];
                return (
                  <label className="settingToggle" key={key}>
                    <span className="settingLabel">
                      <Icon size={15} />
                      {sidebarLabels[i]}
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={!prefs[`hide:${key}`]}
                      disabled={busy}
                      onChange={() => toggle(`hide:${key}`)}
                    />
                  </label>
                );
              })}
              <label className="settingToggle">
                <span className="settingLabel"><Star size={15} />{ru ? "Умные списки" : "Smart lists"}</span>
                <input type="checkbox" role="switch" checked={!hideSmart} onChange={() => { setHideSmart(!hideSmart); setHideSmartLists(!hideSmart); }} />
              </label>
            </div>
          </>
        ) : settingsPage === "shortcuts" ? (
          <>
            {desktop.settings?.quickCapture && (
              <SettingsSnap
                ru={ru}
                config={desktop.settings.quickCapture}
                onChange={desktop.setQuickCapture}
              />
            )}
            <ShortcutSettings
              lang={lang}
              paletteLabel={paletteLabel}
              shortcuts={shortcuts}
              update={updateShortcuts}
            />
          </>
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
            {option(
              "folderTaskBadges",
              ru
                ? "Число невыполненных задач на папках"
                : "Open tasks badge on folders",
            )}
            {option("wide", ru ? "Использовать всю ширину" : "Use full width")}
            <label className="settingToggle">
              <span className="settingLabel">
                {ru ? "Сводка дня во вкладке «Сегодня»" : "Today summary card"}
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={!hideToday}
                onChange={() => {
                  setHideToday(!hideToday);
                  setHideTodaySummary(!hideToday);
                }}
              />
            </label>
            <h4>{ru ? "Список задач" : "Task list"}</h4>
            <small>
              {ru
                ? "В открытой задаче все данные остаются видны."
                : "The details panel always shows the full task."}
            </small>
            <div className="sidebarOptions">
              {taskFields.map((key) => {
                const [label, Icon] = fields[key];
                return (
                  <label className="settingToggle" key={key}>
                    <span className="settingLabel">
                      <Icon size={15} />
                      {label}
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      disabled={busy}
                      checked={!prefs[`hideTask:${key}`]}
                      onChange={() => toggle(`hideTask:${key}`)}
                    />
                  </label>
                );
              })}
            </div>
          </>
        ) : settingsPage === "agents" ? (
          <SettingsAgents lang={lang} busy={busy} />
        ) : (
          <SettingsStorage
            lang={lang}
            live={live}
            desktop={desktop}
            inboxInfo={inboxInfo}
            busy={busy}
            openInbox={openInbox}
            resetDemo={resetDemo}
          />
        )}
      </div>
    </div>
  );
}
