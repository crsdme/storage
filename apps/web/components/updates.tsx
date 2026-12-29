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
      ? ru
        ? `Скачивание обновления… ${progress}%`
        : `Downloading update… ${progress}%`
      : checking
        ? ru
          ? "Проверка обновлений…"
          : "Checking for updates…"
        : release?.failed
          ? ru
            ? "Не удалось проверить пакет обновления."
            : "Could not verify the update package."
          : version
            ? (ru ? "Доступна версия " : "Available version ") + version
            : release?.offline
              ? ru
                ? "Нет подключения к GitHub или релизов пока нет."
                : "Offline or no releases published yet."
              : ru
                ? "Установлена последняя версия."
                : "You are up to date.";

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
              : `${ru ? "Установить" : "Install"} ${version}`}
          </button>
        )}
        <button disabled={busy || checking} onClick={() => run(checkUpdate)}>
          <RefreshCw />
          {ru ? "Проверить" : "Check"}
        </button>
      </div>
      {error && (
        <small role="alert">
          {ru
            ? "Не удалось выполнить действие. Проверьте подключение или пакет обновления."
            : "Action failed. Check your connection or update package."}
        </small>
      )}
    </section>
  );
}
