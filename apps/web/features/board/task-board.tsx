import { msg } from "../../locales";
import React, { useState } from "react";
import { Columns3, GripVertical } from "lucide-react";
import type { BoardLayout, Card } from "../../../../packages/contracts";
import { BoardColumns, standardColumns } from "./board-columns";
import { Choice } from "../../components/inputs";
import { ColorDot } from "../../components/color-label";

export function TaskBoard({
  layout,
  configure,
  cards,
  ru,
  selected,
  open,
  disabled,
  save,
}: {
  layout: BoardLayout;
  configure: (layout: BoardLayout) => Promise<void>;
  cards: Card[];
  ru: boolean;
  selected: Card["id"] | null;
  open: (id: Card["id"]) => void;
  disabled: boolean;
  save: (card: Card) => void;
}) {
  const [editing, edit] = useState(false);
  const [showHidden, reveal] = useState(false);
  const custom = new Set(layout.columns.map((c) => c.id));
  const stage = (card: Card) =>
    card.done
      ? "done"
      : !card.inProgress
        ? "todo"
        : card.boardColumn && custom.has(card.boardColumn)
          ? card.boardColumn
          : "doing";
  const [dragged, drag] = useState<Card["id"] | null>(null);
  const [target, highlight] = useState<string | null>(null);
  const active = cards.find((card) => card.id === dragged);
  function reset() {
    drag(null);
    highlight(null);
  }
  const [todo, doing, done] = standardColumns(ru);
  const hidden = layout.hidden ?? [];
  const hiddenCount = cards.filter((card) =>
    hidden.includes(stage(card)),
  ).length;
  const options: [string, string][] = [
    todo,
    doing,
    ...layout.columns.map((c): [string, string] => [c.id, c.name]),
    done,
  ].filter(([key]) => showHidden || !hidden.includes(key));
  function move(card: Card, to: string) {
    if (disabled || stage(card) === to) return;
    save({
      ...card,
      done: to === "done",
      inProgress: to === "doing" || custom.has(to),
      boardColumn: custom.has(to) ? to : undefined,
    });
  }
  return (
    <>
      <button
        className="gap-1.5 py-1.5 px-2 text-[13px]"
        disabled={disabled}
        onClick={() => edit(true)}
      >
        <Columns3 />
        {msg(ru).viewsBoardColumns}
      </button>
      {!!hidden.length && (hiddenCount > 0 || showHidden) && (
        <button className="gap-1.5 py-1.5 px-2 text-[13px]" onClick={() => reveal(!showHidden)}>
          {showHidden
            ? msg(ru).viewsHideRemovedColumns
            : msg(ru).viewsShowHiddenTasks}{" "}
          ({hiddenCount})
        </button>
      )}
      {editing && (
        <BoardColumns
          layout={layout}
          configure={async (next) => {
            await configure(next);
            reveal(false);
          }}
          ru={ru}
          close={() => edit(false)}
        />
      )}
      <div
        className="grid gap-2.5 overflow-x-auto py-2.5"
        style={{
          gridTemplateColumns: `repeat(${options.length}, minmax(180px, 1fr))`,
        }}
      >
        {options.map(([key, label]) => {
          const tasks = cards.filter((card) => stage(card) === key);
          const over = active && target === key && stage(active) !== key;
          const first = active?.pin ? 0 : tasks.findIndex((card) => !card.pin);
          const position = first < 0 ? tasks.length : first;
          return (
            <section
              key={key}
              className={
                "flex flex-col min-h-[188px] p-[9px] rounded-xl border text-[13px] " +
                (over ? "bg-[#578fff14] border-accent" : "bg-[#ffffff08] border-[#ffffff0f]")
              }
              aria-label={label}
              onDragOver={(event) => {
                if (disabled || !active) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                highlight(key);
              }}
              onDragLeave={(event) => {
                if (
                  !event.currentTarget.contains(
                    event.relatedTarget as Node | null,
                  )
                )
                  highlight((old) => (old === key ? null : old));
              }}
              onDrop={(event) => {
                reset();
                if (!active) return;
                event.preventDefault();
                event.stopPropagation();
                move(active, key);
              }}
            >
              <strong className="flex items-center gap-2 py-[5px] px-1 [&>span[title]]:truncate">
                <span className={"w-2 h-2 rounded-full " + (key === "doing" ? "bg-[#79aaff]" : key === "done" ? "bg-[#64cc9c]" : "bg-[#9899a2]")} />
                <span title={label}>{label}</span> <small>{tasks.length}</small>
              </strong>
              {over && (
                <div
                  className="boardPreview border border-dashed border-accent bg-[#578fff1c] text-[#b6d2ff] rounded-lg [overflow-wrap:anywhere] mt-2 p-3 pointer-events-none"
                  aria-hidden
                  style={{ order: position * 2 + 1 }}
                >
                  {active.name}
                </div>
              )}
              {tasks.map((card, i) => (
                <div
                  key={card.id}
                  style={{ order: 2 * i + 2 }}
                  className={
                    "boardCard bg-surface mt-2 border border-edge rounded-lg p-1.5 has-[[aria-pressed='true']]:border-accent [&_button]:w-full [&_button]:justify-start [&_button]:text-left [&_button]:whitespace-normal [&_button]:[overflow-wrap:anywhere] [&_button]:h-auto [&[draggable='true']>button:first-child]:cursor-grab [&[draggable='true']>button:first-child]:items-start [&[draggable='true']>button:first-child]:py-1.5 [&[draggable='true']>button:first-child]:px-[3px] [&[draggable='true']>button:first-child]:gap-[5px] [&[draggable='true']>button:first-child]:leading-[1.45] [&_.choice]:w-fit [&_.choice]:max-w-[calc(100%-20px)] [&_.choice]:mt-[5px] [&_.choice]:mb-0.5 [&_.choice]:ml-5 [&_.choice]:justify-between [&_.choice]:text-fg-soft [&_.choice]:text-xs [&_.choice]:min-h-[26px] [&_.choice]:py-[3px] [&_.choice]:px-[7px] [&_.choice_span:first-child]:truncate " +
                    (active?.id === card.id ? "opacity-50 border-dashed" : "")
                  }
                  draggable={!disabled}
                  onDragStart={(event) => {
                    const el = event.currentTarget;
                    event.dataTransfer.setDragImage(
                      el,
                      Math.min(el.offsetWidth / 2, 110),
                      18,
                    );
                    drag(card.id);
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData(
                      "application/x-storage-task",
                      "task",
                    );
                  }}
                  onDragEnd={reset}
                >
                  <button
                    disabled={disabled}
                    aria-pressed={selected === card.id}
                    onClick={() => open(card.id)}
                  >
                    <GripVertical aria-hidden className="boardGrip text-muted flex-none" />
                    <ColorDot color={card.color} ru={ru} />
                    {card.name}
                  </button>
                  {!disabled && (
                    <Choice
                      align="start"
                      label={
                        (msg(ru).viewsTaskStatus) + card.name
                      }
                      options={options}
                      value={key}
                      change={(to) => move(card, to)}
                    />
                  )}
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
