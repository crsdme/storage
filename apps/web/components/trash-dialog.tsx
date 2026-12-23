import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Snapshot, TrashEntry } from "../../../packages/contracts";

export function TrashDialog({
  ru,
  db,
  load,
  path,
  restore,
  close,
}: {
  ru: boolean;
  db: Snapshot;
  load?: (op: string, arg: unknown) => Promise<TrashEntry[]>;
  path: (key: string) => string;
  restore: (entry: TrashEntry) => Promise<void>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<TrashEntry[]>();
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const title = ru ? "Корзина" : "Trash";
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let active = true;
    if (load) {
      load("trash", {})
        .then((data) => {
          if (active) {
            setRows(data.slice(0, 50));
            setMore(data.length > 50);
          }
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    } else {
      setRows(
        (db.trash ?? []).map(({ card, time }) => ({
          id: card.id,
          name: card.name,
          folder: card.folder,
          time,
          seq: time,
          attachments: card.files.length,
        })),
      );
    }
    return () => {
      active = false;
    };
  }, [load, db.trash]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="operationReview"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <strong>{title}</strong>
        <button disabled={busy} onClick={close}>
          {ru ? "Закрыть" : "Close"}
        </button>
      </header>
      {error && <small role="alert">{error}</small>}
      <div className="reviewBody">
        {rows?.length === 0 && <p>{ru ? "Корзина пуста" : "Trash is empty"}</p>}
        {rows?.map((row) => (
          <div className="trashRow" key={row.id}>
            <div>
              <strong>{row.name}</strong>
              <small>
                {path(row.folder)} ·{" "}
                {new Date(row.time).toLocaleDateString(ru ? "ru" : "en")} ·{" "}
                {ru ? "Вложений" : "Attachments"} {row.attachments}
              </small>
            </div>
            <button disabled={busy} onClick={() => run(() => restore(row))}>
              {ru ? "Восстановить" : "Restore"}
            </button>
          </div>
        ))}
        {more && load && rows && (
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const page = await load("trash", {
                  before: rows[rows.length - 1].seq,
                });
                setRows([...rows, ...page.slice(0, 50)]);
                setMore(page.length > 50);
              })
            }
          >
            {ru ? "Показать ещё" : "Show more"}
          </button>
        )}
      </div>
    </dialog>
  );
}
