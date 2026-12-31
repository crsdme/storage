import { msg } from "../../locales";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ArrowDown, Plus, Trash2, Undo2 } from "lucide-react";
import type { BoardLayout } from "../../../../packages/contracts";

export function BoardColumns({
  layout,
  ru,
  configure,
  close,
}: {
  layout: BoardLayout;
  ru: boolean;
  configure: (layout: BoardLayout) => Promise<void>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [original] = useState(layout);
  const [rows, set] = useState(original.columns);
  const [hidden, hide] = useState(original.hidden ?? []);
  const empty = hidden.length === 3 && !rows.length;
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const title = msg(ru).viewsBoardColumns;
  const columns = rows.map((row) => ({ ...row, name: row.name.trim() }));
  const names = columns.map((c) => c.name.toLowerCase());
  const duplicate =
    new Set(names).size !== names.length ||
    names.some((n) =>
      [
        "to do",
        "in progress",
        "done",
        "к выполнению",
        "в работе",
        "готово",
      ].includes(n),
    );
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function move(i: number, step: number) {
    const next = [...rows];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    set(next);
  }
  async function submit() {
    if (busy || empty || duplicate || names.includes("")) return;
    wait(true);
    try {
      await configure({ version: original.version, columns, hidden });
      close();
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="operationReview columnEditor w-[min(560px,94vw)] max-h-[85vh] p-4 open:flex open:flex-col open:gap-3 [&>header]:flex [&>header]:items-center [&>header]:justify-between [&>header]:gap-2 [&>footer]:flex [&>footer]:items-center [&>footer]:justify-between [&>footer]:gap-2 [&_button]:py-[7px] [&_button]:px-2.5 [&_button]:border [&_button]:border-edge [&_button]:shrink-0 [&>footer_button]:text-inherit [&>footer_button]:gap-1.5 [&>footer_button:last-child]:bg-primary [&>footer_button:last-child]:text-primary-fg"
      aria-label={title}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (
          e.key === "Enter" &&
          e.target instanceof HTMLInputElement &&
          !e.nativeEvent.isComposing
        )
          void submit();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <strong>{title}</strong>
        <button disabled={busy} onClick={close}>
          {msg(ru).cancel}
        </button>
      </header>
      <small>
        {msg(ru).viewsStandardColumnsCanBe}
      </small>
      <div className="overflow-auto [overflow-wrap:anywhere] [&_p]:whitespace-pre-wrap [&_p]:mt-1 [&_p]:mb-2.5 [&_b]:text-xs [&_b]:text-[#93c5fd]">
        {standardColumns(ru).map(([id, name]) => {
          const removed = hidden.includes(id);
          const label = removed
            ? msg(ru).viewsRestoreColumn
            : msg(ru).viewsRemoveFromBoard;
          return (
            <div key={id} className="flex items-center gap-1.5 flex-wrap my-[5px] pl-2 [&>button]:gap-1.5 [&>button]:text-[13px]">
              <span className={"w-2 h-2 rounded-full " + (id === "doing" ? "bg-[#79aaff]" : id === "done" ? "bg-[#64cc9c]" : "bg-[#9899a2]")} />
              <span style={{ flex: 1, opacity: removed ? 0.5 : 1 }}>
                {name}
              </span>
              <button
                disabled={busy}
                title={label}
                aria-label={label + " · " + name}
                onClick={() =>
                  hide(
                    removed
                      ? hidden.filter((key) => key !== id)
                      : [...hidden, id],
                  )
                }
              >
                {removed ? (
                  <>
                    <Undo2 />
                    {msg(ru).viewsRestore}
                  </>
                ) : (
                  <Trash2 />
                )}
              </button>
            </div>
          );
        })}
        {rows.map(({ id, name }, i) => (
          <div className="flex gap-[5px] my-[5px] [&_input]:min-w-0 [&_input]:flex-1 [&_input]:py-[7px] [&_input]:px-2.5 [&_input]:border [&_input]:border-edge [&_input]:rounded-[7px] [&_input]:bg-[#ffffff08] [&_input]:text-inherit" key={id}>
            <input
              autoFocus={!name}
              disabled={busy}
              aria-label={(msg(ru).viewsColumn) + (i + 1)}
              maxLength={48}
              value={name}
              placeholder={msg(ru).viewsColumnName}
              onChange={(e) =>
                set(
                  rows.map((r) =>
                    r.id === id ? { id, name: e.target.value } : r,
                  ),
                )
              }
            />
            <button
              disabled={busy || !i}
              title={msg(ru).viewsMoveUp}
              onClick={() => move(i, -1)}
            >
              <ArrowUp />
            </button>
            <button
              disabled={busy || i === rows.length - 1}
              title={msg(ru).viewsMoveDown}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
            <button
              disabled={busy}
              title={msg(ru).viewsRemoveColumn}
              onClick={() => set(rows.filter((r) => r.id !== id))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      {empty && (
        <small role="alert">
          {msg(ru).viewsKeepAtLeastOne}
        </small>
      )}
      {duplicate && (
        <small role="alert">
          {msg(ru).viewsUseDistinctColumnNames}
        </small>
      )}
      {error && <small role="alert">{error}</small>}
      <footer>
        <button
          disabled={busy || rows.length >= 20 || names.includes("")}
          onClick={() => set([...rows, { id: crypto.randomUUID(), name: "" }])}
        >
          <Plus />
          {msg(ru).viewsAddColumn}
        </button>
        <button
          disabled={busy || empty || duplicate || names.includes("")}
          onClick={submit}
        >
          {msg(ru).save}
        </button>
      </footer>
    </dialog>
  );
}

export function standardColumns(ru: boolean): [string, string][] {
  return [
    ["todo", msg(ru).viewsToDo],
    ["doing", msg(ru).viewsInProgress],
    ["done", msg(ru).done],
  ];
}
