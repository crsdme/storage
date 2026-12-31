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
    <section className="flex flex-col gap-2.5 px-4 py-3.5 my-2 border border-edge rounded-[11px] bg-surface [&_h4]:m-0 [&_h4]:text-[14.5px] [&_h4]:font-medium [&_h4]:text-fg [&_small]:m-0 [&_small]:leading-[1.5]">
      <div className="flex flex-col gap-1">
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
      <div className="flex items-center flex-wrap gap-2 [&_button]:gap-[7px] [&_button]:px-3 [&_button]:py-[7px] [&_button]:border [&_button]:border-edge [&_button]:rounded-lg [&_button]:bg-subtle [&_button]:text-fg [&_button]:text-[13px] [&_button:hover:not(:disabled)]:bg-hover [&_button:hover:not(:disabled)]:border-edge-strong [&_button.primary]:bg-primary [&_button.primary]:border-primary [&_button.primary]:text-primary-fg">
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
