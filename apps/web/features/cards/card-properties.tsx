import { msg } from "../../locales";
import { ExternalLink } from "lucide-react";
import React, { useRef } from "react";
import type {
  Card,
  LabelColor,
  Language,
  LibrarySchema,
  PropertyDefinition,
  PropertyValue,
} from "../../../../packages/contracts";
import { Checkbox } from "../../components/ui";
import { Choice, DateField } from "../../components/inputs";
import { DateTimeField } from "../../components/date-time-field";
import { ColorPicker } from "../../components/color-label";
import { findEntityType } from "../../lib/entity-types";
import { resolvePropertyVisual } from "../../lib/property-defaults";
import {
  CARD_PROP_VAL_CLS,
  FilesPropControl,
  OptionPicker,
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
  onAttachFiles?: (files: FileList | null, single?: boolean, propId?: string) => void;
  onOpenCard?: (card: Card) => void;
  onTagClick?: (tag: string) => void;
}) {
  const ru = lang === "ru";
  const m = msg(ru);
  const et = findEntityType(schema, card, lang);
  const props = et?.properties ?? [];
  const allFilePropIds = props.filter((p) => p.type === "files").map((p) => p.id);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileSingleRef = useRef(false);
  const filePropIdRef = useRef<string | undefined>(undefined);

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
          allFilePropIds={allFilePropIds}
          ru={ru}
          onUpdateCard={onUpdateCard}
          onPick={
            onAttachFiles
              ? (single, propId) => {
                  fileSingleRef.current = single;
                  filePropIdRef.current = propId;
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
        <Checkbox
          aria-label={prop.name}
          checked={checked}
          onCheckedChange={(v) =>
            prop.id === "done"
              ? onUpdateCard({ ...card, done: v === true })
              : setPropValue(prop.id, v === true)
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
        <div className="flex items-center gap-1 w-full min-w-0">
          <TextPropInput
            type="url"
            value={url}
            placeholder="https://…"
            immediate={immediate}
            onSave={(v) => setPropValue(prop.id, v.trim())}
          />
          {valid && (
            <a
              className="flex-none inline-flex items-center justify-center w-6 h-6 rounded-md text-muted hover:bg-hover hover:text-fg [&_svg]:w-[13px] [&_svg]:h-[13px]"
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
      const options = (prop.options ?? []).map((o) => ({
        value: o.id,
        label: o.label,
        color: o.color,
      }));
      const raw = values[prop.id];
      const current = typeof raw === "string" && raw ? [raw] : [];
      return (
        <OptionPicker
          label={prop.name}
          multiple={false}
          options={options}
          value={current}
          placeholder="—"
          searchPlaceholder={m.search}
          emptyLabel={m.cardsNoMatchingCards}
          clearLabel={m.clear}
          removeLabel={m.remove}
          onChange={(next) => setPropValue(prop.id, next[0] ?? "")}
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
      const options = (prop.options ?? []).map((o) => ({
        value: isTags ? o.label : o.id,
        label: o.label,
        color: o.color,
      }));
      return (
        <OptionPicker
          label={prop.name}
          multiple
          allowCreate={isTags || options.length === 0}
          isTags={isTags}
          options={options}
          value={selected}
          placeholder={m.cardsSelect}
          addPlaceholder={m.cardsAddEnter}
          searchPlaceholder={m.search}
          emptyLabel={m.cardsNoMatchingCards}
          clearLabel={m.clear}
          removeLabel={m.remove}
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
    <div className="flex flex-col gap-0.5 mt-2 mb-3.5 pt-1.5 pb-2 border-b border-edge">
      <input
        ref={fileInputRef}
        hidden
        type="file"
        onChange={(e) => {
          onAttachFiles?.(e.target.files, fileSingleRef.current, filePropIdRef.current);
          e.target.value = "";
        }}
      />
      {props.map((prop) => {
        const visual = resolvePropertyVisual(prop);
        return (
          <div className="grid grid-cols-[132px_minmax(0,1fr)] items-start gap-1.5 min-h-8" key={prop.id}>
            <span
              className="inline-flex items-center gap-[7px] py-1.5 pr-1 pl-0 text-[13px] text-muted min-w-0 [&_svg]:w-3.5 [&_svg]:h-3.5 [&_svg]:flex-none [&_svg]:opacity-80 [&>span]:truncate"
              title={prop.name}
            >
              {visual.emoji ? (
                <span className="inline-flex items-center justify-center w-[15px] h-[15px] text-[13px] leading-none shrink-0">{visual.emoji}</span>
              ) : (
                React.createElement(visual.Icon, {
                  style: visual.color ? { color: visual.color } : undefined,
                })
              )}
              <span>{prop.name}</span>
            </span>
            <div className={CARD_PROP_VAL_CLS}>{renderControl(prop)}</div>
          </div>
        );
      })}
    </div>
  );
}
