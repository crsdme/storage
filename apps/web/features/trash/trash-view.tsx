import { useEffect, useState } from "react";
import { FileText, Paperclip, RotateCcw, Trash2 } from "lucide-react";
import type { FileTrashEntry, TrashEntry } from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { api, live } from "../../lib/api";
import { getMessages } from "../../locales";
import { formatFileSize, hasKnownSize } from "../files/file-view-controls";

type TrashTab = "all" | "cards" | "files";

export function TrashView() {
  const { db, derived, mutations, bulk } = useLibrary();
  const ru = derived.ru;
  const load = live ? api : undefined;
  const path = (key: string) =>
    derived.validDestination(key)
      ? derived.pathLabel(key)
      : ru
        ? "Папка удалена → Входящие"
        : "Folder deleted → Inbox";
  const restore = mutations.restoreCard;
  const restoreFile = bulk.restoreFile;
  const [rows, setRows] = useState<TrashEntry[]>();
  const [more, setMore] = useState(false);
  const [fileRows, setFileRows] = useState<FileTrashEntry[]>();
  const [moreFiles, setMoreFiles] = useState(false);
  const [tab, setTab] = useState<TrashTab>("all");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const m = getMessages(ru ? "ru" : "en");

  useEffect(() => {
    let active = true;
    if (load) {
      Promise.all([load("trash", {}), load("fileTrash", {})])
        .then(([cardsData, filesData]) => {
          if (!active) return;
          const cards = cardsData as TrashEntry[];
          const files = filesData as FileTrashEntry[];
          setRows(cards.slice(0, 50));
          setMore(cards.length > 50);
          setFileRows(files.slice(0, 50));
          setMoreFiles(files.length > 50);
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
      setFileRows(
        (db.fileTrash ?? []).map(({ cardId, cardName, file, time }, idx) => ({
          seq: time,
          fileIndex: idx,
          cardId,
          cardName,
          name: file.name,
          size: file.size,
          hash: file.hash,
          container: file.container,
          time,
        })),
      );
    }
    return () => {
      active = false;
    };
  }, [load, db.rev, db.trash, db.fileTrash]);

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

  const cardCount = rows?.length ?? 0;
  const fileCount = fileRows?.length ?? 0;
  const total = cardCount + fileCount;
  const loaded = rows !== undefined && fileRows !== undefined;
  const showCards = (tab === "all" || tab === "cards") && cardCount > 0;
  const showFiles = (tab === "all" || tab === "files") && fileCount > 0;

  return (
    <div className="trashView">
      {error && <small role="alert">{error}</small>}
      {loaded && total > 0 && (
        <div className="fileModes trashTabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "all"}
            aria-pressed={tab === "all"}
            onClick={() => setTab("all")}
          >
            {ru ? "Все" : "All"} <small>{total}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cards"}
            aria-pressed={tab === "cards"}
            onClick={() => setTab("cards")}
          >
            <FileText size={14} />
            {m.trashCardsSection} <small>{cardCount}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "files"}
            aria-pressed={tab === "files"}
            onClick={() => setTab("files")}
          >
            <Paperclip size={14} />
            {m.trashFilesSection} <small>{fileCount}</small>
          </button>
        </div>
      )}
      {loaded && total === 0 && (
        <div className="trashEmpty">
          <Trash2 size={28} />
          <p>{ru ? "Корзина пуста" : "Trash is empty"}</p>
        </div>
      )}
      {loaded && total > 0 && !showCards && !showFiles && (
        <div className="trashEmpty">
          <p>
            {tab === "cards"
              ? ru
                ? "Удалённых карточек нет"
                : "No deleted cards"
              : ru
                ? "Удалённых файлов нет"
                : "No deleted files"}
          </p>
        </div>
      )}
      {showCards && rows && (
        <section className="trashSection" aria-label={m.trashCardsSection}>
          {tab === "all" && fileCount > 0 && (
            <strong className="trashSectionTitle">{m.trashCardsSection}</strong>
          )}
          <div className="trashList">
            {rows.map((row) => (
              <div className="trashRow" key={row.id}>
                <span className="trashIcon">
                  <FileText size={16} />
                </span>
                <div className="trashMeta">
                  <strong>{row.name}</strong>
                  <small>
                    {path(row.folder)} ·{" "}
                    {new Date(row.time).toLocaleDateString(ru ? "ru" : "en")}
                    {row.attachments > 0
                      ? ` · ${ru ? "Вложений" : "Attachments"} ${row.attachments}`
                      : ""}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => restore(row))}
                >
                  <RotateCcw size={14} />
                  {ru ? "Восстановить" : "Restore"}
                </button>
              </div>
            ))}
          </div>
          {more && load && (
            <button
              type="button"
              className="trashMore"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const page = (await load("trash", {
                    before: rows[rows.length - 1].seq,
                  })) as TrashEntry[];
                  setRows([...rows, ...page.slice(0, 50)]);
                  setMore(page.length > 50);
                })
              }
            >
              {ru ? "Показать ещё" : "Show more"}
            </button>
          )}
        </section>
      )}
      {showFiles && fileRows && (
        <section className="trashSection" aria-label={m.trashFilesSection}>
          {tab === "all" && cardCount > 0 && (
            <strong className="trashSectionTitle">{m.trashFilesSection}</strong>
          )}
          <div className="trashList">
            {fileRows.map((row) => (
              <div className="trashRow" key={`${row.seq}:${row.fileIndex}`}>
                <span className="trashIcon">
                  <Paperclip size={16} />
                </span>
                <div className="trashMeta">
                  <strong>{row.name}</strong>
                  <small>
                    {row.cardName}
                    {hasKnownSize(row.size)
                      ? ` · ${formatFileSize(row.size, ru)}`
                      : ""}{" "}
                    · {new Date(row.time).toLocaleDateString(ru ? "ru" : "en")}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => restoreFile(row))}
                >
                  <RotateCcw size={14} />
                  {ru ? "Восстановить" : "Restore"}
                </button>
              </div>
            ))}
          </div>
          {moreFiles && load && (
            <button
              type="button"
              className="trashMore"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const page = (await load("fileTrash", {
                    before: fileRows[fileRows.length - 1].seq,
                  })) as FileTrashEntry[];
                  setFileRows([...fileRows, ...page.slice(0, 50)]);
                  setMoreFiles(page.length > 50);
                })
              }
            >
              {ru ? "Показать ещё" : "Show more"}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
