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
import type { useDesktop } from "../../components/desktop";
import { Choice } from "../../components/inputs";
import { ShortcutSettings } from "../../components/shortcuts";
import { Updates } from "../../components/updates";
import { SettingsStorage } from "./settings-storage";
import { SettingsAgents } from "./settings-agents";
import { SettingsSnap } from "./settings-snap";
import { SettingsSchema } from "./settings-schema";
import { getAppTheme, getHideSmartLists, getHideTodaySummary, setAppTheme, setHideSmartLists, setHideTodaySummary, type AppTheme } from "../../lib/ui-state";
import { msg, getMessages } from "../../locales";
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
  const [theme, setTheme] = useState<AppTheme>(() => getAppTheme(prefs.graphite));
  const m = getMessages(lang);
  const fields: Record<TaskField, [string, LucideIcon]> = {
    description: [msg(ru).description, AlignLeft],
    thumbnail: [msg(ru).settingsThumbnail, Image],
    folder: [msg(ru).settingsFolderOrType, Folder],
    author: [msg(ru).settingsAuthor, User],
    progress: [msg(ru).settingsStepProgress, ListChecks],
    attachments: [msg(ru).settingsAttachmentCount, Paperclip],
    due: [msg(ru).dueDate, Calendar],
    reminder: [msg(ru).reminder, Bell],
    modified: [msg(ru).settingsModifiedTime, Clock],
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
    ["general", m.general, SlidersHorizontal],
    ["entities", msg(ru).settingsEntities, Layers],
    ["look", msg(ru).settingsAppearance, Palette],
    ["sidebar", msg(ru).settingsSidebar, PanelLeft],
    ["storage", msg(ru).settingsStorage, HardDrive],
    ["agents", m.agentsTab, Bot],
    ["shortcuts", msg(ru).settingsShortcuts, Keyboard],
  ] as const;
  const headings: Record<SettingsPage, string> = {
    general: msg(ru).settingsGeneralSettings,
    entities: msg(ru).settingsEntityTypesProperties,
    look: msg(ru).settingsCustomizeAppearance,
    sidebar: msg(ru).settingsSidebarSections,
    storage: msg(ru).settingsLocalLibrary,
    agents: m.agentsHeading,
    shortcuts: msg(ru).viewsKeyboardShortcuts,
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
    <div className="surface settings" role="region" aria-label={m.settings}>
      <header>
        <b>{m.settings}</b>
        <button title={m.close} disabled={busy} onClick={close}>
          <ArrowLeft />
          {msg(ru).backToLibrary}
        </button>
      </header>
      <div className="form">
        <h1>{m.settings}</h1>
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
                {msg(ru).settingsStartInTrayWith}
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
              <span>{m.language}</span>
              <Choice
                label={m.language}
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
                  msg(ru).settingsWindowsNotifications,
                )}
                {option(
                  "privateAlerts",
                  msg(ru).settingsHideTitlesInNotifications,
                )}
                <small>
                  {msg(ru).settingsClosingTheWindowKeeps}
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
              {msg(ru).settingsHiddenSectionsAreStill}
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
                <span className="settingLabel"><Star size={15} />{msg(ru).sidebarSmartLists}</span>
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
              {(
                [
                  ["t3", "previewT3", msg(ru).settingsT3Dark],
                  ["black", "previewBlack", msg(ru).settingsBlack],
                  ["graphite", "previewGray", msg(ru).settingsGraphite],
                ] as const
              ).map(([id, previewClass, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={theme === id}
                  onClick={() => {
                    setTheme(id);
                    setAppTheme(id);
                    const wantGraphite = id === "graphite";
                    if (Boolean(prefs.graphite) !== wantGraphite)
                      void toggle("graphite");
                  }}
                >
                  <span className={previewClass}>
                    <i />
                    <i />
                    <i />
                  </span>
                  {label}
                  {theme === id && <CheckCircle2 />}
                </button>
              ))}
            </div>
            {window.storageDesktop && (
              <small>
                {msg(ru).settingsDragAPanelEdge}
              </small>
            )}

            {option("motionless", msg(ru).settingsReduceMotion)}
            {option("compact", msg(ru).settingsCompactRows)}
            {option(
              "counts",
              msg(ru).settingsSidebarCounts,
            )}
            {option(
              "folderTaskBadges",
              msg(ru).settingsOpenTasksBadgeOn,
            )}
            {option("wide", msg(ru).settingsUseFullWidth)}
            <label className="settingToggle">
              <span className="settingLabel">
                {msg(ru).settingsTodaySummaryCard}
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
            <h4>{msg(ru).settingsTaskList}</h4>
            <small>
              {msg(ru).settingsTheDetailsPanelAlways}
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
