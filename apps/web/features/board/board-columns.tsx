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
  const title = ru ? "Колонки доски" : "Board columns";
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
      className="operationReview columnEditor"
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
          {ru ? "Отмена" : "Cancel"}
        </button>
      </header>
      <small>
        {ru
          ? "Стандартные колонки можно скрыть и вернуть. При удалении своей колонки её задачи перейдут в «В работе»."
          : "Standard columns can be restored. Tasks from deleted custom columns return to In progress."}
      </small>
      <div className="reviewBody">
        {standardColumns(ru).map(([id, name]) => {
          const removed = hidden.includes(id);
          const label = removed
            ? ru
              ? "Вернуть на доску"
              : "Restore column"
            : ru
              ? "Убрать с доски"
              : "Remove from board";
          return (
            <div key={id} className="columnRow standardColumn">
              <span className={"stageDot " + id} />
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
                    {ru ? "Вернуть" : "Restore"}
                  </>
                ) : (
                  <Trash2 />
                )}
              </button>
            </div>
          );
        })}
        {rows.map(({ id, name }, i) => (
          <div className="columnRow" key={id}>
            <input
              autoFocus={!name}
              disabled={busy}
              aria-label={(ru ? "Колонка " : "Column ") + (i + 1)}
              maxLength={48}
              value={name}
              placeholder={ru ? "Название колонки" : "Column name"}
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
              title={ru ? "Выше" : "Move up"}
              onClick={() => move(i, -1)}
            >
              <ArrowUp />
            </button>
            <button
              disabled={busy || i === rows.length - 1}
              title={ru ? "Ниже" : "Move down"}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
            <button
              disabled={busy}
              title={ru ? "Удалить колонку" : "Remove column"}
              onClick={() => set(rows.filter((r) => r.id !== id))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      {empty && (
        <small role="alert">
          {ru ? "Оставьте хотя бы одну колонку." : "Keep at least one column."}
        </small>
      )}
      {duplicate && (
        <small role="alert">
          {ru ? "Названия должны отличаться." : "Use distinct column names."}
        </small>
      )}
      {error && <small role="alert">{error}</small>}
      <footer>
        <button
          disabled={busy || rows.length >= 20 || names.includes("")}
          onClick={() => set([...rows, { id: crypto.randomUUID(), name: "" }])}
        >
          <Plus />
          {ru ? "Добавить колонку" : "Add column"}
        </button>
        <button
          disabled={busy || empty || duplicate || names.includes("")}
          onClick={submit}
        >
          {ru ? "Сохранить" : "Save"}
        </button>
      </footer>
    </dialog>
  );
}

export function standardColumns(ru: boolean): [string, string][] {
  return [
    ["todo", ru ? "К выполнению" : "To do"],
    ["doing", ru ? "В работе" : "In progress"],
    ["done", ru ? "Готово" : "Done"],
  ];
}
