import { msg, t } from "../locales";
import { useEffect, useState } from "react";
import { ArrowUpCircle, RefreshCw } from "lucide-react";
import type { useDesktop } from "./desktop";

export function Updates({
  desktop,
  ru,
}: {
  desktop: Pick<
    ReturnType<typeof useDesktop>,
    "release" | "checking" | "checkUpdate"
  >;
  ru: boolean;
}) {
  const { release, checking, checkUpdate } = desktop;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const version = release?.available;

  useEffect(() => {
    const sub = window.storageDesktop?.onUpdateProgress?.(setProgress);
    return () => sub?.();
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const statusText =
    progress !== null
      ? t(ru, "downloadingUpdateProgress", { progress })
      : checking
        ? msg(ru).settingsCheckingForUpdates
        : release?.failed
          ? msg(ru).settingsCouldNotVerifyThe
          : version
            ? (msg(ru).settingsAvailableVersion) + version
            : release?.offline
              ? msg(ru).settingsOfflineOrNoReleases
              : msg(ru).settingsYouAreUpTo;

  return (
    <section className="settingCard">
      <div className="settingCardHead">
        <h4>
          <ArrowUpCircle />
          Storage {release?.current}
        </h4>
        <small role="status">{statusText}</small>
      </div>
      {progress !== null && (
        <div
          className="updateProgressTrack"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="updateProgressFill"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      <div className="settingCardActions">
        {version && (
          <button
            className="primary"
            disabled={busy || checking}
            onClick={() =>
              run(() => window.storageDesktop!.installUpdate(version))
            }
          >
            {progress !== null
              ? `${progress}%`
              : `${msg(ru).settingsInstall} ${version}`}
          </button>
        )}
        <button disabled={busy || checking} onClick={() => run(checkUpdate)}>
          <RefreshCw />
          {msg(ru).settingsCheck}
        </button>
      </div>
      {error && (
        <small role="alert">
          {msg(ru).settingsActionFailedCheckYour}
        </small>
      )}
    </section>
  );
}
