import { FolderOpen, FolderSync } from "lucide-react";
import { useState } from "react";
import type { FileExportReport, Language } from "../../../../packages/contracts";
import type { useDesktop } from "../../components/desktop";
import { SettingActions, SettingCard, SettingCardHead, SettingPath } from "./settings-ui";
import { getMessages, t } from "../../locales";

export function SettingsFileExport({
  lang,
  desktop,
  busy,
}: {
  lang: Language;
  desktop: Pick<
    ReturnType<typeof useDesktop>,
    "settings" | "chooseFileExportDir"
  >;
  busy: boolean;
}) {
  const m = getMessages(lang);
  const ru = lang === "ru";
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<FileExportReport | null>(null);
  const [error, setError] = useState("");

  if (!window.storageDesktop || !desktop.settings) return null;
  const dir = desktop.settings.fileExportDir;

  async function choose(reset: boolean) {
    setError("");
    setReport(null);
    try {
      await desktop.chooseFileExportDir(reset);
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : m.fileExportError,
      );
    }
  }

  async function runExport() {
    if (running || !dir || !window.storageDesktop?.runFileExport) return;
    setRunning(true);
    setError("");
    setReport(null);
    try {
      setReport(await window.storageDesktop.runFileExport());
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : m.fileExportError,
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <SettingCard className="my-0">
      <SettingCardHead>
        <h4>
          <FolderSync />
          {m.fileExportTitle}
        </h4>
        <small>{m.fileExportHint}</small>
      </SettingCardHead>
      <SettingPath>{dir || m.fileExportNone}</SettingPath>
      <SettingActions>
        <button disabled={busy || running} onClick={() => void choose(false)}>
          <FolderOpen />
          {dir ? m.fileExportChange : m.fileExportChoose}
        </button>
        {dir && (
          <>
            <button
              disabled={busy || running}
              onClick={() => void runExport()}
            >
              <FolderSync />
              {running ? m.fileExportRunning : m.fileExportRun}
            </button>
            <button
              disabled={busy || running}
              onClick={() => void choose(true)}
            >
              {m.fileExportReset}
            </button>
          </>
        )}
      </SettingActions>
      {report && (
        <small role="status" style={{ overflowWrap: "anywhere" }}>
          {m.fileExportDone} ·{" "}
          {t(ru, "fileExportReport", {
            files: report.files,
            written: report.written,
            unchanged: report.unchanged,
            folders: report.folders,
          })}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </SettingCard>
  );
}
