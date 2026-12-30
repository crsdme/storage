import { msg } from "../../locales";
import { AlignLeft, ExternalLink } from "lucide-react";
import React, { useRef } from "react";
import type {
  Card,
  LabelColor,
  Language,
  LibrarySchema,
  PropertyDefinition,
  PropertyValue,
} from "../../../../packages/contracts";
import { Choice, DateField } from "../../components/inputs";
import { DateTimeField } from "../../components/date-time-field";
import { ColorPicker } from "../../components/color-label";
import { findEntityType } from "../../lib/entity-types";
import {
  FilesPropControl,
  MultiSelectPropControl,
  PROP_ICONS,
  RelationPicker,
  TextPropInput,
} from "./card-property-controls";

export function CardProperties({
  card,
  schema,
  lang,
  cards,
  folderOptions,
  immediate,
  onUpdateCard,
  onAttachFiles,
  onOpenCard,
  onTagClick,
}: {
  card: Card;
  schema?: LibrarySchema;
  lang: Language;
  cards?: Card[];
  folderOptions?: [string, string][];
  immediate?: boolean;
  onUpdateCard: (next: Card) => void;
  onAttachFiles?: (files: FileList | null, single?: boolean) => void;
  onOpenCard?: (card: Card) => void;
  onTagClick?: (tag: string) => void;
}) {
  const ru = lang === "ru";
  const et = findEntityType(schema, card, lang);
  const props = et?.properties ?? [];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileSingleRef = useRef(false);

  if (!et) return null;
  const values = card.props ?? {};

  function setPropValue(propId: string, val: PropertyValue) {
    const next = { ...values };
    if (val === null || val === "" || (Array.isArray(val) && !val.length)) {
      delete next[propId];
    } else {
      next[propId] = val;
    }
    onUpdateCard({
      ...card,
      props: Object.keys(next).length ? next : undefined,
    });
  }

  function renderControl(prop: PropertyDefinition) {
    if (prop.type === "list") {
      const value =
        prop.id === "list"
          ? card.folder || "inbox"
          : typeof values[prop.id] === "string"
            ? (values[prop.id] as string)
            : "";
      const options = folderOptions ?? [["inbox", msg(ru).inbox]];
      return (
        <Choice
          folder
          label={prop.name}
          value={value}
          options={options}
          change={(v) =>
            prop.id === "list"
              ? onUpdateCard({ ...card, folder: v || "inbox" })
              : setPropValue(prop.id, v)
          }
        />
      );
    }

    if (prop.type === "files") {
      return (
        <FilesPropControl
          card={card}
          prop={prop}
          ru={ru}
          onUpdateCard={onUpdateCard}
          onPick={
            onAttachFiles
              ? (single) => {
                  fileSingleRef.current = single;
                  if (fileInputRef.current) {
                    fileInputRef.current.multiple = !single;
                    fileInputRef.current.click();
                  }
                }
              : undefined
          }
        />
      );
    }

    if (prop.type === "checkbox") {
      const checked =
        prop.id === "done" ? Boolean(card.done) : Boolean(values[prop.id]);
      return (
        <input
          type="checkbox"
          className="taskCheck"
          aria-label={prop.name}
          checked={checked}
          onChange={(e) =>
            prop.id === "done"
              ? onUpdateCard({ ...card, done: e.target.checked })
              : setPropValue(prop.id, e.target.checked)
          }
        />
      );
    }

    if (prop.type === "date") {
      const val =
        prop.id === "due"
          ? card.due || ""
          : typeof values[prop.id] === "string"
            ? (values[prop.id] as string)
            : "";
      return (
        <DateField
          bare
          label={prop.name}
          value={val}
          russian={ru}
          change={(v) =>
            prop.id === "due"
              ? onUpdateCard({ ...card, due: v })
              : setPropValue(prop.id, v)
          }
        />
      );
    }

    if (prop.type === "reminder") {
      const val =
        prop.id === "remind"
          ? card.remind || ""
          : typeof values[prop.id] === "string"
            ? (values[prop.id] as string)
            : "";
      return (
        <DateTimeField
          label={prop.name}
          value={val}
          russian={ru}
          change={(v) =>
            prop.id === "remind"
              ? onUpdateCard({ ...card, remind: v })
              : setPropValue(prop.id, v)
          }
        />
      );
    }

    if (prop.type === "color") {
      const color =
        prop.id === "color"
          ? card.color
          : typeof values[prop.id] === "string"
            ? (values[prop.id] as LabelColor)
            : undefined;
      return (
        <ColorPicker
          color={color}
          ru={ru}
          change={(c) =>
            prop.id === "color"
              ? onUpdateCard({ ...card, color: c ?? undefined })
              : setPropValue(prop.id, c ?? null)
          }
        />
      );
    }

    if (prop.type === "text") {
      const raw = values[prop.id];
      return (
        <TextPropInput
          type="text"
          value={typeof raw === "string" ? raw : ""}
          placeholder={msg(ru).cardsEmpty}
          immediate={immediate}
          onSave={(v) => setPropValue(prop.id, v)}
        />
      );
    }

    if (prop.type === "number") {
      const raw = values[prop.id];
      return (
        <TextPropInput
          type="number"
          value={typeof raw === "number" ? String(raw) : ""}
          placeholder="0"
          immediate={immediate}
          onSave={(v) => {
            const trimmed = v.trim();
            if (!trimmed) setPropValue(prop.id, null);
            else {
              const n = Number(trimmed);
              if (Number.isFinite(n)) setPropValue(prop.id, n);
            }
          }}
        />
      );
    }

    if (prop.type === "url") {
      const url = typeof values[prop.id] === "string" ? (values[prop.id] as string) : "";
      const valid = /^https?:\/\//i.test(url);
      return (
        <div className="propUrlRow">
          <TextPropInput
            type="url"
            value={url}
            placeholder="https://…"
            immediate={immediate}
            onSave={(v) => setPropValue(prop.id, v.trim())}
          />
          {valid && (
            <a
              className="propUrlOpen"
              href={url}
              target="_blank"
              rel="noreferrer"
              title={msg(ru).cardsOpenLink}
            >
              <ExternalLink />
            </a>
          )}
        </div>
      );
    }

    if (prop.type === "select") {
      const options: [string, string][] = [
        ["", "—"],
        ...(prop.options ?? []).map((o): [string, string] => [o.id, o.label]),
      ];
      const raw = values[prop.id];
      return (
        <Choice
          label={prop.name}
          value={typeof raw === "string" ? raw : ""}
          options={options}
          change={(v) => setPropValue(prop.id, v)}
        />
      );
    }

    if (prop.type === "multi_select") {
      const isTags = prop.id === "tags";
      const selected = isTags
        ? (card.tags ?? [])
        : Array.isArray(values[prop.id])
          ? (values[prop.id] as string[])
          : [];
      return (
        <MultiSelectPropControl
          prop={prop}
          selected={selected}
          isTags={isTags}
          ru={ru}
          onTagClick={onTagClick}
          onChange={(next) =>
            isTags
              ? onUpdateCard({ ...card, tags: next.length ? next : undefined })
              : setPropValue(prop.id, next)
          }
        />
      );
    }

    if (prop.type === "relation") {
      const isLinks = prop.id === "links";
      const ids = isLinks
        ? (card.linkedIds ?? []).map(String)
        : Array.isArray(values[prop.id])
          ? (values[prop.id] as string[])
          : [];
      return (
        <RelationPicker
          cardId={card.id}
          prop={prop}
          ids={ids}
          cards={cards}
          schema={schema}
          lang={lang}
          folderOptions={folderOptions}
          onOpenCard={onOpenCard}
          onChange={(next) =>
            isLinks
              ? onUpdateCard({ ...card, linkedIds: next.length ? next : undefined })
              : setPropValue(prop.id, next)
          }
        />
      );
    }
    return null;
  }

  return (
    <div className="cardProperties">
      <input
        ref={fileInputRef}
        hidden
        type="file"
        onChange={(e) => {
          onAttachFiles?.(e.target.files, fileSingleRef.current);
          e.target.value = "";
        }}
      />
      {props.map((prop) => (
        <div className="cardPropRow" key={prop.id}>
          <span className="cardPropLabel" title={prop.name}>
            {React.createElement(PROP_ICONS[prop.type] ?? AlignLeft)}
            <span>{prop.name}</span>
          </span>
          <div className="cardPropVal">{renderControl(prop)}</div>
        </div>
      ))}
    </div>
  );
}
