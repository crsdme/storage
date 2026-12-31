import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import React, { useMemo, useState } from "react";
import type {
  Card,
  LabelColor,
  Language,
  LibrarySchema,
  ListViewDefinition,
  PropertyDefinition,
} from "../../../../packages/contracts";
import { labelColors } from "../../../../packages/contracts";
import { msg } from "../../locales";
import { Checkbox } from "../../components/ui";
import { Choice, DateField } from "../../components/inputs";
import { ColorDot, colorName } from "../../components/color-label";
import { useProgressiveSlice } from "../../hooks/use-progressive-slice";
import { CardMark } from "../cards/card-mark";
import { PROP_ICONS, TextPropInput } from "../cards/card-property-controls";
import {
  allSchemaProperties,
  readPropValue,
  writePropValue,
} from "./view-utils";

function ReadBtn({
  label,
  className,
  onClick,
  children,
}: {
  label: string;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={
        "w-full min-h-[26px] py-0.5 px-1.5 justify-start rounded-md text-[13px] text-fg-soft text-left truncate hover:bg-hover" +
        (className ? ` ${className}` : "")
      }
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function TableView({
  cards,
  view,
  schema,
  lang,
  selectedId,
  folderOptions,
  doneTitle,
  onSelect,
  onCommit,
  onSort,
}: {
  cards: Card[];
  view: ListViewDefinition;
  schema?: LibrarySchema;
  lang: Language;
  selectedId: Card["id"] | null;
  folderOptions: [string, string][];
  doneTitle: string;
  onSelect: (id: Card["id"]) => void;
  onCommit: (next: Card) => void;
  onSort: (propId: string) => void;
}) {
  const ru = lang === "ru";
  const [activeCell, setActiveCell] = useState<string | null>(null);
  const { limit, hasMore, sentinelRef } = useProgressiveSlice(
    cards,
    `${view.id}:${cards.length}`,
    60,
  );
  const visibleCards = useMemo(() => cards.slice(0, limit), [cards, limit]);
  const folderMap = useMemo(() => new Map(folderOptions), [folderOptions]);

  const allProps = useMemo(
    () => allSchemaProperties(schema, lang, view.entityTypeId),
    [schema, lang, view.entityTypeId],
  );
  const columns = useMemo(() => {
    if (view.visibleProps?.length) {
      const byId = new Map(allProps.map((p) => [p.id, p]));
      return view.visibleProps
        .map((id) => byId.get(id))
        .filter((p): p is PropertyDefinition => !!p);
    }
    return allProps.filter((p) => p.type !== "files").slice(0, 5);
  }, [allProps, view.visibleProps]);

  function renderCell(card: Card, prop: PropertyDefinition) {
    const val = readPropValue(card, prop);
    const cellKey = `${card.id}:${prop.id}`;
    const isEditing = activeCell === cellKey;
    const edit = () => setActiveCell(cellKey);
    const done = () => setActiveCell(null);

    if (prop.type === "checkbox") {
      return (
        <Checkbox
          aria-label={prop.name}
          checked={Boolean(val)}
          onCheckedChange={(v) => onCommit(writePropValue(card, prop, v === true))}
        />
      );
    }
    if (prop.type === "select") {
      if (!isEditing) {
        const label =
          typeof val === "string" && val
            ? (prop.options?.find((o) => o.id === val)?.label ?? val)
            : "—";
        return <ReadBtn label={prop.name} onClick={edit}>{label}</ReadBtn>;
      }
      return (
        <Choice
          label={prop.name}
          value={typeof val === "string" ? val : ""}
          options={[
            ["", "—"],
            ...(prop.options ?? []).map((o): [string, string] => [o.id, o.label]),
          ]}
          change={(v) => { onCommit(writePropValue(card, prop, v)); done(); }}
        />
      );
    }
    if (prop.type === "list") {
      const folderId = typeof val === "string" ? val : "inbox";
      if (!isEditing) {
        return <ReadBtn label={prop.name} onClick={edit}>{folderMap.get(folderId) ?? folderId}</ReadBtn>;
      }
      return (
        <Choice
          folder
          label={prop.name}
          value={folderId}
          options={folderOptions}
          change={(v) => { onCommit(writePropValue(card, prop, v)); done(); }}
        />
      );
    }
    if (prop.type === "date") {
      const dateStr = typeof val === "string" ? val : "";
      if (!isEditing) {
        return <ReadBtn label={prop.name} onClick={edit}>{dateStr || "—"}</ReadBtn>;
      }
      return (
        <DateField
          bare
          label={prop.name}
          value={dateStr}
          russian={ru}
          change={(v) => { onCommit(writePropValue(card, prop, v)); done(); }}
        />
      );
    }
    if (prop.type === "color") {
      const color = typeof val === "string" ? (val as LabelColor) : undefined;
      if (!isEditing) {
        return (
          <ReadBtn label={prop.name} className="flex items-center gap-1.5" onClick={edit}>
            {color && <ColorDot color={color} ru={ru} />}
            <span>{color ? colorName(color, ru) : "—"}</span>
          </ReadBtn>
        );
      }
      return (
        <div className="flex items-center gap-1.5">
          {color && <ColorDot color={color} ru={ru} />}
          <Choice
            label={prop.name}
            value={color ?? ""}
            options={[
              ["", "—"],
              ...labelColors.map((c): [string, string] => [c, colorName(c, ru)]),
            ]}
            change={(v) => { onCommit(writePropValue(card, prop, v || null)); done(); }}
          />
        </div>
      );
    }
    if (prop.type === "number") {
      if (!isEditing) {
        return <ReadBtn label={prop.name} onClick={edit}>{typeof val === "number" ? String(val) : "—"}</ReadBtn>;
      }
      return (
        <TextPropInput
          type="number"
          value={typeof val === "number" ? String(val) : ""}
          placeholder="—"
          onSave={(v) => {
            const trimmed = v.trim();
            if (!trimmed) onCommit(writePropValue(card, prop, null));
            else {
              const n = Number(trimmed);
              if (Number.isFinite(n)) onCommit(writePropValue(card, prop, n));
            }
            done();
          }}
        />
      );
    }
    if (prop.type === "text") {
      if (!isEditing) {
        return <ReadBtn label={prop.name} onClick={edit}>{typeof val === "string" && val ? val : "—"}</ReadBtn>;
      }
      return (
        <TextPropInput
          type="text"
          value={typeof val === "string" ? val : ""}
          placeholder="—"
          onSave={(v) => { onCommit(writePropValue(card, prop, v)); done(); }}
        />
      );
    }
    if (prop.type === "url") {
      const url = typeof val === "string" ? val : "";
      return (
        <div className="flex items-center gap-1 w-full min-w-0">
          {isEditing ? (
            <TextPropInput
              type="url"
              value={url}
              placeholder="—"
              onSave={(v) => { onCommit(writePropValue(card, prop, v.trim())); done(); }}
            />
          ) : (
            <ReadBtn label={prop.name} onClick={edit}>{url || "—"}</ReadBtn>
          )}
          {/^https?:\/\//i.test(url) && (
            <a
              className="flex-none inline-flex items-center justify-center w-6 h-6 rounded-md text-muted hover:bg-hover hover:text-fg [&_svg]:w-[13px] [&_svg]:h-[13px]"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink />
            </a>
          )}
        </div>
      );
    }
    if (prop.type === "multi_select") {
      const list = Array.isArray(val) ? val : [];
      const optMap = new Map((prop.options ?? []).map((o) => [o.id, o.label]));
      return (
        <div className="flex items-center gap-1 flex-nowrap overflow-hidden">
          {list.slice(0, 3).map((id) => (
            <span className="schemaOptionChip" key={id}>
              {prop.id === "tags" ? `#${optMap.get(id) ?? id}` : (optMap.get(id) ?? id)}
            </span>
          ))}
          {list.length > 3 && <small>+{list.length - 3}</small>}
        </div>
      );
    }
    if (prop.type === "files") {
      return <small className="text-muted">{card.files.length || "—"}</small>;
    }
    return <small className="text-muted">{val ? String(val) : "—"}</small>;
  }

  return (
    <div className="mt-3 overflow-x-auto border border-edge rounded-[10px] bg-surface">
      <table className="w-full border-collapse text-[13px] [&_th]:border-b [&_th]:border-r [&_th]:border-edge [&_th:last-child]:border-r-0 [&_td]:border-b [&_td]:border-r [&_td]:border-edge [&_td:last-child]:border-r-0 [&_td]:py-[5px] [&_td]:px-2 [&_td]:text-left [&_td]:align-middle [&_thead_th]:bg-subtle [&_thead_th]:p-0 [&_thead_th]:whitespace-nowrap [&_thead_th_button]:w-full [&_thead_th_button]:h-[34px] [&_thead_th_button]:px-2.5 [&_thead_th_button]:justify-start [&_thead_th_button]:gap-1.5 [&_thead_th_button]:text-[12px] [&_thead_th_button]:font-medium [&_thead_th_button]:text-muted [&_thead_th_button]:rounded-none [&_thead_th_button:hover]:bg-hover [&_thead_th_button:hover]:text-fg [&_thead_th_svg]:w-[13px] [&_thead_th_svg]:h-[13px] [&_thead_th_svg]:opacity-75 [&_tfoot_td]:border-b-0 [&_tfoot_td]:bg-subtle [&_tfoot_td]:text-[12px] [&_tfoot_td]:text-muted [&_tfoot_td]:py-[7px] [&_tfoot_td]:px-2.5">
        <thead>
          <tr>
            <th className="min-w-[220px]">
              <button type="button" onClick={() => onSort("title")}>
                <span>{msg(ru).title}</span>
                {view.sortBy === "title" &&
                  (view.sortDir === "desc" ? <ArrowDown /> : <ArrowUp />)}
              </button>
            </th>
            {columns.map((col) => (
              <th key={col.id}>
                <button type="button" onClick={() => onSort(col.id)}>
                  {React.createElement(PROP_ICONS[col.type])}
                  <span>{col.name}</span>
                  {view.sortBy === col.id &&
                    (view.sortDir === "desc" ? <ArrowDown /> : <ArrowUp />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleCards.map((card) => (
            <tr
              key={String(card.id)}
              className={
                "hover:bg-[var(--row-hover)] " +
                (card.id === selectedId ? "bg-[var(--row-active)]" : "")
              }
            >
              <td>
                <div className="flex items-center gap-2 min-w-0">
                  <CardMark
                    card={card}
                    doneTitle={doneTitle}
                    onToggleDone={() => onCommit({ ...card, done: !card.done })}
                  />
                  <button
                    type="button"
                    className={
                      "flex-1 min-w-0 justify-start py-0.5 px-1 h-auto min-h-[26px] font-medium text-fg truncate " +
                      (card.done ? "line-through opacity-55" : "")
                    }
                    onClick={() => onSelect(card.id)}
                  >
                    {card.name}
                  </button>
                </div>
              </td>
              {columns.map((col) => (
                <td
                  key={col.id}
                  className="min-w-[120px] max-w-[220px] [&_.choice]:w-full [&_.choice]:justify-between [&_.choice]:border-transparent [&_.choice]:bg-transparent [&_.choice]:h-[26px] [&_.choice]:min-h-[26px] [&_.choice]:px-1 [&_.choice]:text-[12.5px] [&_.dateTrigger]:w-full [&_.dateTrigger]:justify-between [&_.dateTrigger]:border-transparent [&_.dateTrigger]:bg-transparent [&_.dateTrigger]:h-[26px] [&_.dateTrigger]:min-h-[26px] [&_.dateTrigger]:px-1 [&_.dateTrigger]:text-[12.5px]"
                >
                  {renderCell(card, col)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>
              {msg(ru).viewsCount}: <b>{cards.length}</b>
            </td>
            {columns.map((col) => {
              if (col.type === "number") {
                const sum = cards.reduce((acc, c) => {
                  const v = readPropValue(c, col);
                  return acc + (typeof v === "number" ? v : 0);
                }, 0);
                return (
                  <td key={col.id}>
                    {msg(ru).viewsSum}: <b>{Number(sum.toFixed(2))}</b>
                  </td>
                );
              }
              if (col.type === "checkbox") {
                const checked = cards.filter((c) => Boolean(readPropValue(c, col))).length;
                return (
                  <td key={col.id}>
                    <b>{checked}</b>/{cards.length}
                  </td>
                );
              }
              return <td key={col.id} />;
            })}
          </tr>
        </tfoot>
      </table>
      {hasMore && <div ref={sentinelRef} className="h-px w-full" aria-hidden="true" />}
    </div>
  );
}
