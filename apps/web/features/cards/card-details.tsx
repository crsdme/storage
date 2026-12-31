import type React from "react";
import { NotionEditor } from "../../components/notion-editor";
import { repeatName } from "../../components/repeat-field";
import { Pin, X, User, Clock3, Ellipsis, Pencil } from "lucide-react";
import type { useDesktop } from "../../components/desktop";
import { RIGHT_SHEET_CLS, RIGHT_SHEET_HEADER_CLS, RightPanelGrip } from "../../components/ui";
import { ListIconGlyph } from "../../components/list-meta-picker";
import { msg, cardTypeLabel, getMessages } from "../../locales";
import { useLibrary } from "../../contexts/library-context";
import { findEntityType } from "../../lib/entity-types";
import { CardProperties } from "./card-properties";
import type { Card, Language } from "../../../../packages/contracts";
import { InlineTitle } from "./card-inline-fields";
type Props = {
  card: Card;
  cards?: Card[];
  desktop: ReturnType<typeof useDesktop>;
  lang: Language;
  folder: string;
  modified: string;
  reminderTime: (value: string | number) => string;
  mark: React.ReactNode;
  star: React.ReactNode;
  steps: React.ReactNode;
  attachments: React.ReactNode;
  similar: React.ReactNode;
  links: React.ReactNode;
  history?: React.ReactNode;
  onPin: () => void;
  onTag: (tag: string) => void;
  onCommit: (next: Card) => void;
  onOpenCard?: (card: Card) => void;
  onClose: () => void;
  onEdit: () => void;
  moreLabel: string;
  closing?: boolean;
  onMore: React.MouseEventHandler<HTMLButtonElement>;
};
export function CardDetails({
  card: x,
  cards,
  desktop: _desktop,
  lang,
  modified,
  reminderTime,
  star,
  steps,
  attachments,
  similar,
  history,
  onPin,
  onTag,
  onCommit,
  onOpenCard,
  onClose,
  onEdit,
  moreLabel,
  closing,
  onMore,
}: Props) {
  const ru = lang === "ru",
    m = getMessages(lang);
  const { db } = useLibrary();
  const entityType = findEntityType(db.schema, x, lang);
  const folderOptions: [string, string][] = [
    ["inbox", msg(ru).inbox],
    ...db.folders.map(([id, name]): [string, string] => [id, name]),
  ];
  return (
    <aside className={"detail " + RIGHT_SHEET_CLS + (closing ? " closing" : "") + " [&_h2]:text-lg [&_h2]:tracking-[-0.03em] [&_p]:text-sm [&_p]:leading-[1.58] [&_header_.taskCheck]:mr-[3px]"}>
      <RightPanelGrip label={msg(ru).cardsDetailsWidth} />
      <header className={RIGHT_SHEET_HEADER_CLS}>
        <ListIconGlyph icon={entityType?.icon} color={entityType?.color} />
        {entityType?.name ?? cardTypeLabel(lang, x.type)}
        <div className="actions">
          {star}
          <button
            className={
              x.pin
                ? "text-accent bg-accent-soft border border-accent/30 hover:bg-accent-soft [&_svg]:fill-current"
                : ""
            }
            aria-pressed={!!x.pin}
            title={x.pin ? m.unpin : m.pin}
            onClick={onPin}
          >
            <Pin />
          </button>
          <button title={m.close} onClick={onClose}>
            <X />
          </button>
        </div>
      </header>
      <div className="detailBody py-[18px] px-5 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] [&::-webkit-scrollbar]:w-1.5" key={x.id}>
        <InlineTitle
          card={x}
          ru={ru}
          onSave={(name) => onCommit({ ...x, name })}
        />
        <CardProperties
          card={x}
          schema={db.schema}
          lang={lang}
          cards={cards}
          folderOptions={folderOptions}
          onUpdateCard={onCommit}
          onOpenCard={onOpenCard}
          onTagClick={onTag}
        />
        <NotionEditor
          key={String(x.id)}
          value={x.body}
          placeholder={
            msg(ru).cardsWriteTextPasteMarkdown
          }
          onBlurSave={(body) => {
            if (body !== x.body)
              onCommit({ ...x, body, bodyFormat: "markdown" });
          }}
        />
        {steps}
        {x.repeat && <small>{repeatName(x.repeat, ru)}</small>}
        {x.done && x.doneAt && (
          <small>
            {msg(ru).cardsCompleted} · {reminderTime(x.doneAt)}
          </small>
        )}
        {x.files.length > 0 && (
          <>
            <h4>{m.attachments}</h4>
            {attachments}
          </>
        )}
        <dl className="mt-6 border-t border-edge pt-3.5 [&>div]:justify-between [&>div]:py-[9px] [&>div]:text-[13px] [&>div]:text-[#d5d5df] [&_dt]:text-[13px] [&_dt]:whitespace-nowrap [&_dd]:[overflow-wrap:anywhere]">
          {(
            [
              [
                User,
                m.createdBy,
                [x.author === "You" ? m.you : x.author, x.model]
                  .filter(Boolean)
                  .join(" · "),
              ],
              [Clock3, m.modified, modified],
            ] as [typeof User, string, string][]
          ).map(([Icon, k, v]) => (
            <div key={k}>
              <dt>
                <Icon />
                {k}
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {similar}
        {history}
      </div>

      <footer className="h-14 gap-2 py-2.5 px-4 bg-surface text-[13px] shrink-0 [&_button]:h-[34px] [&_button]:min-w-[34px] [&_button]:justify-center [&_button]:rounded-lg [&_button]:border [&_button]:border-edge [&_button]:bg-surface-2 [&_button:hover]:bg-[#ffffff19]">
        <button className="editCard flex-1 bg-surface-2 text-fg font-medium" onClick={onEdit}>
          <Pencil />
          {m.edit}
        </button>
        <button title={moreLabel} aria-haspopup="menu" onClick={onMore}>
          <Ellipsis />
        </button>
      </footer>
    </aside>
  );
}
