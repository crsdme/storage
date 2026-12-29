import { msg } from "../../locales";
import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import React, { useMemo } from "react";
import type {
  Card,
  LabelColor,
  Language,
  LibrarySchema,
  ListViewDefinition,
  PropertyDefinition,
} from "../../../../packages/contracts";
import { labelColors } from "../../../../packages/contracts";
import { Choice, DateField } from "../../components/inputs";
import { ColorDot, colorName } from "../../components/color-label";
import { CardMark } from "../cards/card-mark";
import { PROP_ICONS, TextPropInput } from "../cards/card-property-controls";
import {
  allSchemaProperties,
  readPropValue,
  writePropValue,
} from "./view-utils";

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
    if (prop.type === "checkbox") {
      return (
        <input
          type="checkbox"
          className="taskCheck"
          aria-label={prop.name}
          checked={Boolean(val)}
          onChange={(e) => onCommit(writePropValue(card, prop, e.target.checked))}
        />
      );
    }
    if (prop.type === "select") {
      return (
        <Choice
          label={prop.name}
          value={typeof val === "string" ? val : ""}
          options={[
            ["", "—"],
            ...(prop.options ?? []).map((o): [string, string] => [o.id, o.label]),
          ]}
          change={(v) => onCommit(writePropValue(card, prop, v))}
        />
      );
    }
    if (prop.type === "list") {
      return (
        <Choice
          folder
          label={prop.name}
          value={typeof val === "string" ? val : "inbox"}
          options={folderOptions}
          change={(v) => onCommit(writePropValue(card, prop, v))}
        />
      );
    }
    if (prop.type === "date") {
      return (
        <DateField
          bare
          label={prop.name}
          value={typeof val === "string" ? val : ""}
          russian={ru}
          change={(v) => onCommit(writePropValue(card, prop, v))}
        />
      );
    }
    if (prop.type === "color") {
      const color = typeof val === "string" ? (val as LabelColor) : undefined;
      return (
        <div className="tableColorCell">
          {color && <ColorDot color={color} ru={ru} />}
          <Choice
            label={prop.name}
            value={color ?? ""}
            options={[
              ["", "—"],
              ...labelColors.map((c): [string, string] => [c, colorName(c, ru)]),
            ]}
            change={(v) => onCommit(writePropValue(card, prop, v || null))}
          />
        </div>
      );
    }
    if (prop.type === "number") {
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
          }}
        />
      );
    }
    if (prop.type === "text") {
      return (
        <TextPropInput
          type="text"
          value={typeof val === "string" ? val : ""}
          placeholder="—"
          onSave={(v) => onCommit(writePropValue(card, prop, v))}
        />
      );
    }
    if (prop.type === "url") {
      const url = typeof val === "string" ? val : "";
      return (
        <div className="propUrlRow">
          <TextPropInput
            type="url"
            value={url}
            placeholder="—"
            onSave={(v) => onCommit(writePropValue(card, prop, v.trim()))}
          />
          {/^https?:\/\//i.test(url) && (
            <a className="propUrlOpen" href={url} target="_blank" rel="noreferrer">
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
        <div className="tableChips">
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
      return <small className="tableMuted">{card.files.length || "—"}</small>;
    }
    return <small className="tableMuted">{val ? String(val) : "—"}</small>;
  }

  return (
    <div className="notionTableWrap">
      <table className="notionTable">
        <thead>
          <tr>
            <th className="titleCol">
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
          {cards.map((card) => (
            <tr
              key={String(card.id)}
              className={
                (card.id === selectedId ? "active " : "") +
                (card.done ? "done" : "")
              }
            >
              <td className="titleCell">
                <div className="tableTitleInner">
                  <CardMark
                    card={card}
                    doneTitle={doneTitle}
                    onToggleDone={() => onCommit({ ...card, done: !card.done })}
                  />
                  <button
                    type="button"
                    className="tableTitleBtn"
                    onClick={() => onSelect(card.id)}
                  >
                    {card.name}
                  </button>
                </div>
              </td>
              {columns.map((col) => (
                <td key={col.id} className="propCell">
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
    </div>
  );
}
