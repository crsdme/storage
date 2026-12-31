import { Download, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { BackupReport, Language } from "../../../../packages/contracts";
import { api } from "../../lib/api";
import { SettingActions, SettingCard, SettingCardHead } from "./settings-ui";
import { getMessages, t } from "../../locales";

function exportFilename(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Storage-export-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export function SettingsBackup({
  lang,
  busy,
}: {
  lang: Language;
  busy: boolean;
}) {
  const m = getMessages(lang);
  const ru = lang === "ru";
  const [runningBackup, setRunningBackup] = useState(false);
  const [backupResult, setBackupResult] = useState<BackupReport | null>(null);
  const [backupError, setBackupError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportCount, setExportCount] = useState<number | null>(null);
  const [exportError, setExportError] = useState(false);

  async function runBackup() {
    if (runningBackup || !window.storageDesktop?.createBackup) return;
    setRunningBackup(true);
    setBackupError("");
    setBackupResult(null);
    try {
      const report = await window.storageDesktop.createBackup();
      if (report) setBackupResult(report);
    } catch (error) {
      setBackupError(
        error instanceof Error && error.message
          ? error.message
          : m.backupFailed,
      );
    } finally {
      setRunningBackup(false);
    }
  }

  async function exportData() {
    if (exporting) return;
    setExporting(true);
    setExportError(false);
    setExportCount(null);
    try {
      const data = await api("backup");
      const link = document.createElement("a");
      link.download = exportFilename();
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2) + "\n"], {
          type: "application/json;charset=utf-8",
        }),
      );
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
      setExportCount(data.cards.length);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  return (
    <SettingCard className="my-0">
      <SettingCardHead>
        <h4>
          <ShieldCheck />
          {m.backupAndExport}
        </h4>
        {window.storageDesktop && <small>{m.backupHint}</small>}
      </SettingCardHead>
      <SettingActions>
        {window.storageDesktop && (
          <button
            className="primary"
            disabled={busy || runningBackup}
            onClick={() => void runBackup()}
          >
            <ShieldCheck />
            {runningBackup ? m.creatingBackup : m.createBackup}
          </button>
        )}
        <button disabled={busy || exporting} onClick={() => void exportData()}>
          <Download />
          {exporting ? m.exportingJson : m.exportJson}
        </button>
      </SettingActions>
      {backupResult && (
        <small role="status" style={{ overflowWrap: "anywhere" }}>
          {m.backupSuccess} ·{" "}
          {t(ru, "backupCounts", {
            cards: backupResult.cards,
            objects: backupResult.objects,
          })}
          {" · "}
          {backupResult.dest}
        </small>
      )}
      {backupError && <p role="alert">{backupError}</p>}
      {exportCount !== null && (
        <small role="status">
          {m.exportJsonSaved} ·{" "}
          {t(ru, "exportCardsCount", { count: exportCount })}
        </small>
      )}
      {exportError && <p role="alert">{exportError}</p>}
    </SettingCard>
  );
}
