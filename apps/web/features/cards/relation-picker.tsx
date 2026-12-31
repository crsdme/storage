import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Paperclip,
  Search,
  SquareCheckBig,
  X,
} from "lucide-react";
import type {
  Card,
  Language,
  LibrarySchema,
  PropertyDefinition,
} from "../../../../packages/contracts";
import { msg } from "../../locales";
import { ColorDot } from "../../components/color-label";
import {
  PICKER_EMPTY_CLS,
  PICKER_LIST_CLS,
  PICKER_MENU_CLS,
  PICKER_SEARCH_CLS,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui";
import { findEntityType } from "../../lib/entity-types";
import { resolveListIcon } from "../../lib/list-appearance";
import { types } from "./editor-form";
import { PROP_MULTI_CLS, PROP_REL_LINK_CLS, PROP_REL_TRIGGER_CLS } from "./card-property-controls";

function CardTypeGlyph({
  card,
  schema,
  lang,
}: {
  card: Card;
  schema?: LibrarySchema;
  lang: Language;
}) {
  if (card.done) {
    return <CheckCircle2 className="text-[#34d399]" aria-hidden="true" />;
  }
  const et = findEntityType(schema, card, lang);
  if (et?.icon) {
    return React.createElement(resolveListIcon(et.icon), {
      "aria-hidden": true,
      style: et.color ? { color: et.color } : undefined,
    });
  }
  return React.createElement(types[card.type] ?? types[32], {
    "aria-hidden": true,
  });
}

export function RelationPicker({
  cardId,
  prop,
  ids,
  cards,
  schema,
  lang,
  folderOptions,
  onChange,
  onOpenCard,
}: {
  cardId: Card["id"];
  prop: PropertyDefinition;
  ids: string[];
  cards?: Card[];
  schema?: LibrarySchema;
  lang: Language;
  folderOptions?: [string, string][];
  onChange: (next: string[]) => void;
  onOpenCard?: (card: Card) => void;
}) {
  const ru = lang === "ru";
  const m = msg(ru);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const byId = useMemo(
    () => new Map((cards ?? []).map((c) => [String(c.id), c])),
    [cards],
  );
  const folderMap = useMemo(
    () => new Map(folderOptions ?? []),
    [folderOptions],
  );

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (cards ?? []).filter(
      (c) => String(c.id) !== String(cardId) && !ids.includes(String(c.id)),
    );
    if (!q) return list.slice(0, 60);
    return list
      .filter((c) => {
        if (c.name.toLowerCase().includes(q)) return true;
        if (c.tags?.some((t) => t.toLowerCase().includes(q))) return true;
        const folder = folderMap.get(c.folder)?.toLowerCase() ?? "";
        if (folder.includes(q)) return true;
        return c.body.toLowerCase().includes(q);
      })
      .slice(0, 60);
  }, [cards, cardId, ids, query, folderMap]);

  const hasAvailable = (cards ?? []).some(
    (c) => String(c.id) !== String(cardId) && !ids.includes(String(c.id)),
  );

  return (
    <div className={PROP_MULTI_CLS}>
      {hasAvailable && (
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setQuery("");
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              className={PROP_REL_TRIGGER_CLS}
              aria-label={prop.name}
              aria-expanded={open}
            >
              <span>{m.cardsLinkCard}</span>
              <ChevronDown aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className={PICKER_MENU_CLS + " w-[max(var(--radix-popover-trigger-width),260px)] max-w-[min(360px,calc(100vw-24px))]"}
            align="start"
            sideOffset={6}
            collisionPadding={12}
          >
            <div className={PICKER_SEARCH_CLS}>
              <Search aria-hidden="true" />
              <input
                type="text"
                autoFocus
                placeholder={m.cardsSearchCards}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="w-5 h-5 min-w-5 min-h-5 p-0 justify-center rounded-[5px] text-muted [&_svg]:w-3 [&_svg]:h-3"
                  aria-label={m.clear}
                  onClick={() => setQuery("")}
                >
                  <X />
                </button>
              )}
            </div>
            <div className={PICKER_LIST_CLS} role="listbox" aria-label={prop.name}>
              {candidates.length === 0 ? (
                <small className={PICKER_EMPTY_CLS}>{m.cardsNoMatchingCards}</small>
              ) : (
                candidates.map((c) => {
                  const folder = folderMap.get(c.folder);
                  const stepsDone = c.steps?.filter((s) => s.done).length ?? 0;
                  const stepsTotal = c.steps?.length ?? 0;
                  const metaItemCls = "inline-flex items-center gap-[3px] [&_svg]:w-[11px] [&_svg]:h-[11px]";
                  return (
                    <button
                      key={String(c.id)}
                      type="button"
                      role="option"
                      aria-selected={false}
                      className="w-full py-[7px] px-2 min-h-11 flex items-center gap-[9px] rounded-[7px] text-left text-fg hover:bg-hover"
                      onClick={() => {
                        onChange([...ids, String(c.id)]);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <span className="w-[22px] h-[22px] mt-px rounded-md bg-surface-2 border border-edge inline-flex items-center justify-center text-fg-soft flex-none [&_svg]:w-[13px] [&_svg]:h-[13px]">
                        <CardTypeGlyph card={c} schema={schema} lang={lang} />
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="flex items-center text-[13px] font-medium leading-[1.3] min-w-0">
                          <ColorDot color={c.color} ru={ru} />
                          <span className={c.done ? "truncate line-through text-muted" : "truncate"}>{c.name}</span>
                        </span>
                        <span className="flex items-center flex-wrap gap-1.5 text-[11.5px] text-muted">
                          {folder && <span>{folder}</span>}
                          {c.due && (
                            <span className={metaItemCls}>
                              <CalendarDays aria-hidden="true" />
                              {c.due}
                            </span>
                          )}
                          {stepsTotal > 0 && (
                            <span className={metaItemCls}>
                              <SquareCheckBig aria-hidden="true" />
                              {stepsDone}/{stepsTotal}
                            </span>
                          )}
                          {c.files.length > 0 && (
                            <span className={metaItemCls}>
                              <Paperclip aria-hidden="true" />
                              {c.files.length}
                            </span>
                          )}
                          {c.tags && c.tags.length > 0 && (
                            <span className="px-[5px] rounded bg-surface-2 text-fg-soft text-[11px]">
                              #{c.tags[0]}
                              {c.tags.length > 1 ? ` +${c.tags.length - 1}` : ""}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </PopoverContent>
        </Popover>
      )}
      {ids.length > 0 && (
        <div className="flex flex-wrap items-center gap-[5px] w-full py-0.5">
          {ids.map((id) => {
            const target = byId.get(id);
            return (
              <span className="schemaOptionChip max-w-full" key={id}>
                {target && (
                  <span className="inline-flex items-center text-muted flex-none [&_svg]:w-3 [&_svg]:h-3">
                    <CardTypeGlyph card={target} schema={schema} lang={lang} />
                  </span>
                )}
                <button
                  type="button"
                  className={PROP_REL_LINK_CLS}
                  onClick={() => target && onOpenCard?.(target)}
                >
                  {target?.name ?? id.slice(0, 8)}
                </button>
                <button
                  type="button"
                  aria-label={m.remove}
                  onClick={() => onChange(ids.filter((x) => x !== id))}
                >
                  <X />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
