import { msg } from "../../locales";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import {
  labelColors,
  type Card,
  type Language,
  type LibrarySchema,
  type ListViewDefinition,
  type PropertyDefinition,
  type PropertyValue,
} from "../../../../packages/contracts";
import { ColorDot, colorName } from "../../components/color-label";
import { CardMark } from "../cards/card-mark";
import {
  groupableProperties,
  readPropValue,
  writePropValue,
} from "./view-utils";

type ColumnSpec = {
  id: string;
  label: string;
  value: PropertyValue;
  color?: string;
};

function columnsForProperty(prop: PropertyDefinition, ru: boolean): ColumnSpec[] {
  if (prop.type === "select") {
    return [
      { id: "__empty__", label: msg(ru).viewsNoValue, value: null },
      ...(prop.options ?? []).map((o) => ({
        id: o.id,
        label: o.label,
        value: o.id,
        color: o.color,
      })),
    ];
  }
  if (prop.type === "checkbox") {
    return [
      { id: "false", label: msg(ru).viewsOpen, value: false },
      { id: "true", label: msg(ru).done, value: true },
    ];
  }
  if (prop.type === "color") {
    return [
      { id: "__empty__", label: msg(ru).cardsNoLabel, value: null },
      ...labelColors.map((c) => ({
        id: c,
        label: colorName(c, ru),
        value: c,
        color: c,
      })),
    ];
  }
  return [];
}

function columnKeyForValue(val: PropertyValue, prop: PropertyDefinition): string {
  if (prop.type === "checkbox") return val ? "true" : "false";
  if (typeof val === "string" && val) return val;
  return "__empty__";
}

export function MultiKanbanView({
  cards,
  view,
  schema,
  lang,
  selectedId,
  doneTitle,
  onSelect,
  onCommit,
  onNewInColumn,
}: {
  cards: Card[];
  view: ListViewDefinition;
  schema?: LibrarySchema;
  lang: Language;
  selectedId: Card["id"] | null;
  doneTitle: string;
  onSelect: (id: Card["id"]) => void;
  onCommit: (next: Card) => void;
  onNewInColumn?: (prop: PropertyDefinition, value: PropertyValue) => void;
}) {
  const ru = lang === "ru";
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);

  const groupProps = useMemo(
    () => groupableProperties(schema, lang, view.entityTypeId),
    [schema, lang, view.entityTypeId],
  );
  const activeProp =
    groupProps.find((p) => p.id === view.groupBy) ?? groupProps[0];

  const columns = useMemo(() => {
    if (!activeProp) return [];
    const specs = columnsForProperty(activeProp, ru);
    const byCol = new Map<string, Card[]>(specs.map((s) => [s.id, []]));
    for (const card of cards) {
      const key = columnKeyForValue(readPropValue(card, activeProp), activeProp);
      const bucket = byCol.get(key) ?? byCol.get("__empty__");
      bucket?.push(card);
    }
    return specs
      .filter((s) => s.id !== "__empty__" || (byCol.get(s.id)?.length ?? 0) > 0)
      .map((s) => ({ ...s, items: byCol.get(s.id) ?? [] }));
  }, [activeProp, cards, ru]);

  if (!activeProp) {
    return (
      <p className="mt-5 text-muted text-[13.5px]">
        {msg(ru).viewsAddASelectCheckbox}
      </p>
    );
  }

  function handleDrop(col: ColumnSpec) {
    setOverCol(null);
    if (!draggingId || !activeProp) return;
    const card = cards.find((c) => String(c.id) === draggingId);
    setDraggingId(null);
    if (!card) return;
    const currentKey = columnKeyForValue(readPropValue(card, activeProp), activeProp);
    if (currentKey === col.id) return;
    onCommit(writePropValue(card, activeProp, col.value));
  }

  return (
    <div className="flex items-start gap-3 mt-3.5 overflow-x-auto pb-3.5">
      {columns.map((col) => (
        <section
          key={col.id}
          className={
            "flex-[0_0_264px] flex flex-col gap-2 p-2.5 rounded-[11px] border transition-colors " +
            (overCol === col.id
              ? "border-accent bg-accent-soft"
              : "bg-surface border-edge")
          }
          aria-label={col.label}
          onDragOver={(e) => {
            if (!draggingId) return;
            e.preventDefault();
            setOverCol(col.id);
          }}
          onDragLeave={() => {
            if (overCol === col.id) setOverCol(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            handleDrop(col);
          }}
        >
          <header className="flex items-center justify-between px-1 py-0.5 text-[13px]">
            <b>{col.label}</b>
            <small className="text-muted">{col.items.length}</small>
          </header>
          <div className="flex flex-col gap-1.5 min-h-8">
            {col.items.map((card) => (
              <div
                key={String(card.id)}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-storage-entry", String(card.id));
                  setDraggingId(String(card.id));
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setOverCol(null);
                }}
                className={
                  "px-2.5 py-[9px] rounded-lg bg-subtle border cursor-grab hover:bg-hover hover:border-edge-strong " +
                  (card.id === selectedId ? "border-accent" : "border-edge")
                }
              >
                <div className="flex items-center gap-[7px]">
                  <CardMark
                    card={card}
                    doneTitle={doneTitle}
                    onToggleDone={() => onCommit({ ...card, done: !card.done })}
                  />
                  <button
                    type="button"
                    className={
                      "flex-1 min-w-0 justify-start gap-1.5 p-0 min-h-[22px] h-auto text-left text-[13px] font-medium text-fg " +
                      (card.done ? "line-through opacity-55" : "")
                    }
                    onClick={() => onSelect(card.id)}
                  >
                    <ColorDot color={card.color} ru={ru} />
                    <span className="truncate">{card.name}</span>
                  </button>
                </div>
                {card.due && <small className="block mt-[5px] text-muted text-[11.5px]">{card.due}</small>}
              </div>
            ))}
          </div>
          {onNewInColumn && (
            <button
              type="button"
              className="w-full justify-start gap-1.5 h-7 min-h-7 px-1.5 text-[12.5px] text-muted hover:bg-hover hover:text-fg"
              onClick={() => onNewInColumn(activeProp, col.value)}
            >
              <Plus />
              {msg(ru).viewsNewCard}
            </button>
          )}
        </section>
      ))}
    </div>
  );
}
