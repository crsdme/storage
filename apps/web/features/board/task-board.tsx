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
        className="boardSettings"
        disabled={disabled}
        onClick={() => edit(true)}
      >
        <Columns3 />
        {ru ? "Колонки доски" : "Board columns"}
      </button>
      {!!hidden.length && (hiddenCount > 0 || showHidden) && (
        <button className="boardSettings" onClick={() => reveal(!showHidden)}>
          {showHidden
            ? ru
              ? "Скрыть убранные колонки"
              : "Hide removed columns"
            : ru
              ? "Показать скрытые задачи"
              : "Show hidden tasks"}{" "}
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
        className="taskBoard"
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
              className={over ? "boardTarget" : undefined}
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
              <strong>
                <span className={"stageDot " + key} />
                <span title={label}>{label}</span> <small>{tasks.length}</small>
              </strong>
              {over && (
                <div
                  className="boardPreview"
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
                    "boardCard" + (active?.id === card.id ? " isDragging" : "")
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
                    <GripVertical aria-hidden className="boardGrip" />
                    <ColorDot color={card.color} ru={ru} />
                    {card.name}
                  </button>
                  {!disabled && (
                    <Choice
                      align="start"
                      label={
                        (ru ? "Статус задачи " : "Task status ") + card.name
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
