import { useState } from "react";
import { ArrowUpCircle, FolderOpen, RefreshCw } from "lucide-react";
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
  const version = release?.available;
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h4>
        <ArrowUpCircle />
        Storage {release?.current}
      </h4>
      <small role="status">
        {checking
          ? ru
            ? "Проверка обновлений…"
            : "Checking for updates…"
          : release?.failed
            ? ru
              ? "Не удалось проверить пакет обновления."
              : "Could not verify the update package."
            : version
              ? (ru ? "Доступна версия " : "Available version ") + version
              : ru
                ? "В локальной папке нет новых версий."
                : "No newer versions in the local folder."}
      </small>
      <div className="actions" style={{ flexWrap: "wrap" }}>
        {version && (
          <button
            className="primary"
            disabled={busy || checking}
            onClick={() =>
              run(() => window.storageDesktop!.installUpdate(version))
            }
          >
            {ru ? "Установить" : "Install"} {version}
          </button>
        )}
        <button disabled={busy || checking} onClick={() => run(checkUpdate)}>
          <RefreshCw />
          {ru ? "Проверить" : "Check"}
        </button>
        <button
          disabled={busy}
          onClick={() => run(() => window.storageDesktop!.openUpdates())}
        >
          <FolderOpen />
          {ru ? "Папка обновлений" : "Updates folder"}
        </button>
      </div>
      {error && (
        <small role="alert">
          {ru
            ? "Не удалось выполнить действие. Проверьте папку и пакет обновления."
            : "Action failed. Check the folder and update package."}
        </small>
      )}
    </>
  );
}
