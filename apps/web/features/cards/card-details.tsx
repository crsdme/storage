import type React from "react";
import { NotionEditor } from "../../components/notion-editor";
import { repeatName } from "../../components/repeat-field";
import { Pin, X, User, Clock3, Ellipsis, Pencil } from "lucide-react";
import { Grip, type useDesktop } from "../../components/desktop";
import { words } from "../../lib/data";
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
  onMore: React.MouseEventHandler<HTMLButtonElement>;
};
export function CardDetails({
  card: x,
  cards,
  desktop,
  lang,
  modified,
  reminderTime,
  mark,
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
  onMore,
}: Props) {
  const ru = lang === "ru",
    t = words[lang];
  const { db } = useLibrary();
  const entityType = findEntityType(db.schema, x, lang);
  const folderOptions: [string, string][] = [
    ["inbox", ru ? "Входящие" : "Inbox"],
    ...db.folders.map(([id, name]): [string, string] => [id, name]),
  ];
  return (
    <aside className="detail">
      {window.storageDesktop && (
        <Grip
          side="right"
          resize={desktop.resize}
          label={ru ? "Ширина карточки" : "Details width"}
        />
      )}
      <header>
        {mark}
        {entityType?.name ?? t[x.type]}
        <div className="actions">
          {star}
          <button
            className={x.pin ? "pinActive" : ""}
            aria-pressed={!!x.pin}
            title={t[x.pin ? 46 : 45]}
            onClick={onPin}
          >
            <Pin />
          </button>
          <button title={t[44]} onClick={onClose}>
            <X />
          </button>
        </div>
      </header>
      <div className="detailBody" key={x.id}>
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
            ru
              ? "Напишите текст, вставьте Markdown, ссылку или фото…"
              : "Write text, paste Markdown, links, or images…"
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
            {ru ? "Выполнено" : "Completed"} · {reminderTime(x.doneAt)}
          </small>
        )}
        {x.files.length > 0 && (
          <>
            <h4>{t[22]}</h4>
            {attachments}
          </>
        )}
        <dl>
          {(
            [
              [
                User,
                20,
                [x.author === "You" ? t[34] : x.author, x.model]
                  .filter(Boolean)
                  .join(" · "),
              ],
              [Clock3, 52, modified],
            ] as [typeof User, number, string][]
          ).map(([Icon, k, v]) => (
            <div key={k}>
              <dt>
                <Icon />
                {t[k]}
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {similar}
        {history}
      </div>

      <footer>
        <button className="editCard" onClick={onEdit}>
          <Pencil />
          {t[62]}
        </button>
        <button title={moreLabel} aria-haspopup="menu" onClick={onMore}>
          <Ellipsis />
        </button>
      </footer>
    </aside>
  );
}
