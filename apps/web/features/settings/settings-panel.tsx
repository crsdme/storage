import {
  AlignLeft, ArrowLeft, Bell, Bot, Calendar, Clock,
  Copy, Folder, HardDrive, History, Image, Images, Inbox, Keyboard,
  Layers, ListChecks, Palette, PanelLeft, Paperclip, SlidersHorizontal,
  Timer, Trash2, User, type LucideIcon,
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
import { PROP_ROW_CLS } from "../../components/ui";
import { ShortcutSettings } from "../../components/shortcuts";
import { Updates } from "../../components/updates";
import { SettingsStorage } from "./settings-storage";
import { SettingsAgents } from "./settings-agents";
import { SettingsSnap } from "./settings-snap";
import { SettingsSchema } from "./settings-schema";
import { SettingsTheme } from "./settings-theme";
import { getHideTodaySummary, setHideTodaySummary } from "../../lib/ui-state";
import { SETTING_LABEL_CLS } from "./settings-ui";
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
  const [hideToday, setHideToday] = useState(getHideTodaySummary);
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
    <div
      className="surface settings w-full bg-bg text-fg flex flex-col min-h-0 flex-none z-[6] overflow-auto border-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [&>header]:h-[50px] [&>header]:flex-none [&>header]:px-4 [&>header]:text-[13px] [&>header]:text-fg-soft [&>header]:sticky [&>header]:top-0 [&>header]:z-[15] [&>header]:bg-bg [&>header]:justify-start [&>header]:gap-5 [&>header]:border-0 [&>header]:border-b [&>header]:border-edge [&>header>b]:hidden [&>header_button]:-order-1 [.desktop_&>header]:pr-[148px] [.desktop_&>header]:[-webkit-app-region:drag]"
      role="region"
      aria-label={m.settings}
    >
      <header>
        <b>{m.settings}</b>
        <button title={m.close} disabled={busy} onClick={close}>
          <ArrowLeft />
          {msg(ru).backToLibrary}
        </button>
      </header>
      <div className="form my-[clamp(14px,4vh,44px)] mb-[50px] mx-auto flex w-[min(760px,90vw)] px-2.5 gap-1 overflow-visible flex-none min-h-0 [scrollbar-gutter:auto] [&_h1]:font-[650] [&_h1]:text-[31px] [&_h1]:tracking-[-0.05em] [&_h1]:mb-6 [&_h2]:text-2xl [&_h2]:mt-[26px] [&_h2]:mb-[18px] [&>h4]:text-[15px] [&>h4]:text-fg [&>h4]:mt-[22px] [&>small]:leading-[1.65] [&>small]:mt-2.5 [&_p]:mt-[5px] [&_p]:mb-3 [&_.prop]:min-h-14 [&_.prop]:border-b [&_.prop]:border-edge [&_.prop]:font-[450] [&_.prop]:text-sm [&_.settingToggle]:min-h-14 [&_.settingToggle]:border-b [&_.settingToggle]:border-edge [&_.settingToggle]:font-[450] [&_.settingToggle]:text-sm [&_.settingToggle]:cursor-pointer [&_.settingToggle]:py-[5px] [&_.choice]:min-w-[140px] [&_.choice]:justify-between [&_.shortcuts>div]:min-h-[50px]">
        <h1>{m.settings}</h1>
        <div className="settingTabs sticky top-[50px] z-10 bg-bg flex flex-row w-full pt-2.5 pb-3 border-0 border-b border-edge gap-[5px] flex-wrap [&>button]:px-[11px] [&>button]:text-[13px] [&_.active]:bg-surface-2">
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
            <div className={PROP_ROW_CLS}>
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
              <div className="mt-6 pt-4 border-t border-edge">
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
            <div className="sidebarOptions grid grid-cols-2 gap-x-8 mt-3">
              {sidebarSections.map((key, i) => {
                const Icon = sectionIcons[key];
                return (
                  <label className="settingToggle" key={key}>
                    <span className={SETTING_LABEL_CLS}>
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
            <SettingsTheme
              ru={ru}
              graphitePref={Boolean(prefs.graphite)}
              onToggleGraphite={() => void toggle("graphite")}
            />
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
              <span className={SETTING_LABEL_CLS}>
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
            <div className="sidebarOptions grid grid-cols-2 gap-x-8 mt-3">
              {taskFields.map((key) => {
                const [label, Icon] = fields[key];
                return (
                  <label className="settingToggle" key={key}>
                    <span className={SETTING_LABEL_CLS}>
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
