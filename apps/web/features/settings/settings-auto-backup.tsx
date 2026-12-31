import { Clock, FolderOpen, Play } from "lucide-react";
import { useState } from "react";
import type { AutoBackupConfig, Language } from "../../../../packages/contracts";
import { SettingActions, SettingCard, SettingCardHead, SettingPath } from "./settings-ui";
import { Choice } from "../../components/inputs";
import { msg, t, getMessages } from "../../locales";

const INTERVALS = [6, 12, 24, 168] as const;
const KEEP_OPTIONS = [3, 5, 10, 20] as const;

function formatLastRun(iso: string, ru: boolean) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(msg(ru).settingsEnUs, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function SettingsAutoBackup({
  lang,
  busy,
  config,
  onChooseDir,
  onUpdate,
  onRunNow,
}: {
  lang: Language;
  busy: boolean;
  config?: AutoBackupConfig;
  onChooseDir: (reset: boolean) => Promise<AutoBackupConfig>;
  onUpdate: (patch: {
    enabled?: boolean;
    intervalHours?: number;
    keep?: number;
  }) => Promise<AutoBackupConfig>;
  onRunNow: () => Promise<AutoBackupConfig>;
}) {
  const m = getMessages(lang);
  const ru = lang === "ru";
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  if (!window.storageDesktop || !config) return null;

  async function handleChoose(reset: boolean) {
    setError("");
    try {
      await onChooseDir(reset);
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : m.autoBackupFailed,
      );
    }
  }

  async function handleToggle(checked: boolean) {
    setError("");
    try {
      if (checked && !config?.dir) {
        const next = await onChooseDir(false);
        if (!next.dir) return;
      }
      await onUpdate({ enabled: checked });
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : m.autoBackupFailed,
      );
    }
  }

  async function handleRunNow() {
    if (running) return;
    setRunning(true);
    setError("");
    try {
      await onRunNow();
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : m.autoBackupFailed,
      );
    } finally {
      setRunning(false);
    }
  }

  const intervalLabel = (hours: number) => {
    if (hours === 168) return msg(ru).settingsWeekly;
    if (hours === 24) return msg(ru).settingsDaily;
    return t(ru, "everyHours", { hours });
  };

  return (
    <SettingCard className="my-0">
      <SettingCardHead>
        <h4>
          <Clock />
          {m.autoBackupTitle}
        </h4>
        <small>{m.autoBackupHint}</small>
      </SettingCardHead>

      <label className="settingToggle !min-h-10 !border-b-0">
        <span>{m.autoBackupEnable}</span>
        <input
          type="checkbox"
          role="switch"
          checked={config.enabled}
          disabled={busy || running}
          onChange={(e) => void handleToggle(e.target.checked)}
        />
      </label>

      <SettingPath>
        {config.dir || m.autoBackupNotSelected}
      </SettingPath>

      <div className="settingRow" style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <span>{m.autoBackupInterval}</span>
          <Choice
            value={String(config.intervalHours)}
            label={m.autoBackupInterval}
            options={INTERVALS.map((h): [string, string] => [
              String(h),
              intervalLabel(h),
            ])}
            change={(value: string) =>
              void onUpdate({ intervalHours: Number(value) })
            }
          />
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <span>{m.autoBackupKeep}</span>
          <Choice
            value={String(config.keep)}
            label={m.autoBackupKeep}
            options={KEEP_OPTIONS.map((n): [string, string] => [
              String(n),
              String(n),
            ])}
            change={(value: string) =>
              void onUpdate({ keep: Number(value) })
            }
          />
        </label>
      </div>

      <SettingActions>
        {config.dir && (
          <button
            className="primary"
            disabled={busy || running}
            onClick={() => void handleRunNow()}
          >
            <Play />
            {running ? m.creatingBackup : m.autoBackupRunNow}
          </button>
        )}
        <button
          disabled={busy || running}
          onClick={() => void handleChoose(false)}
        >
          <FolderOpen />
          {m.autoBackupChooseFolder}
        </button>
        {config.dir && (
          <button
            disabled={busy || running}
            onClick={() => void handleChoose(true)}
          >
            {m.autoBackupReset}
          </button>
        )}
      </SettingActions>

      {config.lastRunAt && (
        <small role="status" style={{ overflowWrap: "anywhere" }}>
          {m.autoBackupLastRun}: {formatLastRun(config.lastRunAt, ru)}
          {config.lastReport
            ? ` · ${t(ru, "backupCounts", {
                cards: config.lastReport.cards,
                objects: config.lastReport.objects,
              })}`
            : ""}
        </small>
      )}
      {(error || config.lastError) && (
        <p role="alert">{error || config.lastError}</p>
      )}
    </SettingCard>
  );
}
