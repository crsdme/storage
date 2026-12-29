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
      { id: "__empty__", label: ru ? "Без значения" : "No value", value: null },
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
      { id: "false", label: ru ? "Активные" : "Open", value: false },
      { id: "true", label: ru ? "Готово" : "Done", value: true },
    ];
  }
  if (prop.type === "color") {
    return [
      { id: "__empty__", label: ru ? "Без метки" : "No label", value: null },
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
      <p className="kanbanEmptyHint">
        {ru
          ? "Добавьте поле типа Выбор, Флажок или Цвет в схему сущности, чтобы группировать карточки на канбане."
          : "Add a Select, Checkbox, or Color property to your entity schema to group cards on a Kanban board."}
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
    <div className="multiKanban">
      {columns.map((col) => (
        <section
          key={col.id}
          className={"multiKanbanCol" + (overCol === col.id ? " dragOver" : "")}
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
          <header>
            <b>{col.label}</b>
            <small>{col.items.length}</small>
          </header>
          <div className="multiKanbanCards">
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
                  "multiKanbanCard" +
                  (card.id === selectedId ? " active" : "") +
                  (card.done ? " done" : "")
                }
              >
                <div className="multiKanbanCardHead">
                  <CardMark
                    card={card}
                    doneTitle={doneTitle}
                    onToggleDone={() => onCommit({ ...card, done: !card.done })}
                  />
                  <button
                    type="button"
                    className="multiKanbanTitle"
                    onClick={() => onSelect(card.id)}
                  >
                    <ColorDot color={card.color} ru={ru} />
                    <span>{card.name}</span>
                  </button>
                </div>
                {card.due && <small className="multiKanbanMeta">{card.due}</small>}
              </div>
            ))}
          </div>
          {onNewInColumn && (
            <button
              type="button"
              className="multiKanbanAdd"
              onClick={() => onNewInColumn(activeProp, col.value)}
            >
              <Plus />
              {ru ? "Новая карточка" : "New card"}
            </button>
          )}
        </section>
      ))}
    </div>
  );
}
