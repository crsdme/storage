import { useEffect, useState } from "react";
import { FileText, Paperclip, RotateCcw, Trash2 } from "lucide-react";
import type { FileTrashEntry, TrashEntry } from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { api, live } from "../../lib/api";
import { getIntlLocale, msg, getMessages } from "../../locales";
import { formatFileSize, hasKnownSize } from "../files/file-view-controls";

type TrashTab = "all" | "cards" | "files";

export function TrashView() {
  const { db, derived, mutations, bulk } = useLibrary();
  const ru = derived.ru;
  const load = live ? api : undefined;
  const path = (key: string) =>
    derived.validDestination(key)
      ? derived.pathLabel(key)
      : msg(ru).filesFolderDeletedInbox;
  const restore = mutations.restoreCard;
  const restoreFile = bulk.restoreFile;
  const [rows, setRows] = useState<TrashEntry[]>();
  const [more, setMore] = useState(false);
  const [fileRows, setFileRows] = useState<FileTrashEntry[]>();
  const [moreFiles, setMoreFiles] = useState(false);
  const [tab, setTab] = useState<TrashTab>("all");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const m = getMessages(ru);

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

  const trashRowCls =
    "trashRow flex gap-3 items-center py-2.5 px-3 border-b border-edge last:border-b-0 min-w-0 hover:bg-hover/40 [&_strong]:block [&_strong]:text-[13.5px] [&_strong]:font-medium [&_strong]:whitespace-normal [&_strong]:[overflow-wrap:anywhere] [&_small]:block [&_small]:mt-0.5 [&_small]:text-muted [&_button]:shrink-0 [&_button]:gap-1.5 [&_button]:text-[12.5px]";
  const trashIconCls =
    "grid place-items-center w-[30px] h-[30px] shrink-0 rounded-lg bg-subtle text-[#91aedb]";
  const trashListCls = "border border-edge rounded-[11px] bg-surface overflow-hidden";
  const trashTitleCls = "block mt-3 mb-1.5 text-xs tracking-[0.04em] uppercase text-muted";

  return (
    <div className="trashView min-w-0">
      {error && <small role="alert">{error}</small>}
      {loaded && total > 0 && (
        <div
          className="flex items-center gap-1.5 flex-wrap my-2.5 pb-2.5 border-b border-edge [&>button]:gap-1.5 [&>button]:text-[13px] [&_[aria-pressed='true']]:text-fg [&_[aria-pressed='true']]:bg-active [&_small]:text-muted [&_small]:tabular-nums"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "all"}
            aria-pressed={tab === "all"}
            onClick={() => setTab("all")}
          >
            {msg(ru).all} <small>{total}</small>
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
        <div className="flex flex-col items-center justify-center gap-2 py-14 px-4 text-muted text-center">
          <Trash2 size={28} />
          <p>{msg(ru).filesTrashIsEmpty}</p>
        </div>
      )}
      {loaded && total > 0 && !showCards && !showFiles && (
        <div className="flex flex-col items-center justify-center gap-2 py-14 px-4 text-muted text-center">
          <p>
            {tab === "cards"
              ? msg(ru).filesNoDeletedCards
              : msg(ru).filesNoDeletedFiles}
          </p>
        </div>
      )}
      {showCards && rows && (
        <section className="mb-4" aria-label={m.trashCardsSection}>
          {tab === "all" && fileCount > 0 && (
            <strong className={trashTitleCls}>{m.trashCardsSection}</strong>
          )}
          <div className={trashListCls}>
            {rows.map((row) => (
              <div className={trashRowCls} key={row.id}>
                <span className={trashIconCls}>
                  <FileText size={16} />
                </span>
                <div className="flex-1 min-w-0">
                  <strong>{row.name}</strong>
                  <small>
                    {path(row.folder)} ·{" "}
                    {new Date(row.time).toLocaleDateString(getIntlLocale(ru))}
                    {row.attachments > 0
                      ? ` · ${msg(ru).filesAttachments} ${row.attachments}`
                      : ""}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => restore(row))}
                >
                  <RotateCcw size={14} />
                  {msg(ru).filesRestore}
                </button>
              </div>
            ))}
          </div>
          {more && load && (
            <button
              type="button"
              className="mt-2"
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
              {msg(ru).viewsShowMore}
            </button>
          )}
        </section>
      )}
      {showFiles && fileRows && (
        <section className="mb-4" aria-label={m.trashFilesSection}>
          {tab === "all" && cardCount > 0 && (
            <strong className={trashTitleCls}>{m.trashFilesSection}</strong>
          )}
          <div className={trashListCls}>
            {fileRows.map((row) => (
              <div className={trashRowCls} key={`${row.seq}:${row.fileIndex}`}>
                <span className={trashIconCls}>
                  <Paperclip size={16} />
                </span>
                <div className="flex-1 min-w-0">
                  <strong>{row.name}</strong>
                  <small>
                    {row.cardName}
                    {hasKnownSize(row.size)
                      ? ` · ${formatFileSize(row.size, ru)}`
                      : ""}{" "}
                    · {new Date(row.time).toLocaleDateString(getIntlLocale(ru))}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => restoreFile(row))}
                >
                  <RotateCcw size={14} />
                  {msg(ru).filesRestore}
                </button>
              </div>
            ))}
          </div>
          {moreFiles && load && (
            <button
              type="button"
              className="mt-2"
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
              {msg(ru).viewsShowMore}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
