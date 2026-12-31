import { FileSearch } from "lucide-react";
import { useRef, useState } from "react";
import type { IntegrityReport, Language } from "../../../../packages/contracts";
import { SettingActions, SettingCard, SettingCardHead } from "./settings-ui";
import { getMessages } from "../../locales";

function formatHashes(hashes: string[], limit = 8) {
  const head = hashes.slice(0, limit).map((h) => h.slice(0, 12));
  const rest = hashes.length - head.length;
  return rest > 0 ? `${head.join(", ")} (+${rest})` : head.join(", ");
}

export function SettingsIntegrity({
  lang,
  busy,
}: {
  lang: Language;
  busy: boolean;
}) {
  const m = getMessages(lang);
  const inFlight = useRef(false);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [error, setError] = useState("");

  if (!window.storageDesktop?.checkLibrary) return null;

  async function runCheck() {
    if (inFlight.current || !window.storageDesktop?.checkLibrary) return;
    inFlight.current = true;
    setRunning(true);
    setError("");
    try {
      setReport(await window.storageDesktop.checkLibrary());
    } catch (err) {
      setReport(null);
      setError(
        err instanceof Error && err.message ? err.message : m.integrityFailed,
      );
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  }

  const hasIssues =
    report !== null &&
    (report.missing.length > 0 || report.corrupt.length > 0);
  const summary = report
    ? `${hasIssues ? m.integrityIssues : m.integrityOk} · ${m.integrityChecked}: ${report.referenced} · ${m.integrityMissing}: ${report.missing.length} · ${m.integrityCorrupt}: ${report.corrupt.length} · ${m.integrityUnreferenced}: ${report.unreferenced.length}`
    : "";

  return (
    <SettingCard className="my-0">
      <SettingCardHead>
        <h4>
          <FileSearch />
          {m.integrityTitle}
        </h4>
        <small>{m.integrityHint}</small>
      </SettingCardHead>
      <SettingActions>
        <button disabled={busy || running} onClick={() => void runCheck()}>
          <FileSearch />
          {running ? m.integrityRunning : m.integrityRun}
        </button>
      </SettingActions>
      {report &&
        (hasIssues ? (
          <p role="alert" style={{ overflowWrap: "anywhere" }}>
            {summary}
          </p>
        ) : (
          <small role="status" style={{ overflowWrap: "anywhere" }}>
            {summary}
          </small>
        ))}
      {report && report.missing.length > 0 && (
        <small style={{ overflowWrap: "anywhere" }}>
          {m.integrityMissing}: {formatHashes(report.missing)}
        </small>
      )}
      {report && report.corrupt.length > 0 && (
        <small style={{ overflowWrap: "anywhere" }}>
          {m.integrityCorrupt}: {formatHashes(report.corrupt)}
        </small>
      )}
      {report && report.unreferenced.length > 0 && (
        <small style={{ overflowWrap: "anywhere" }}>
          {m.integrityUnreferenced}: {formatHashes(report.unreferenced)}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </SettingCard>
  );
}
