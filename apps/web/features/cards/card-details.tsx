import type React from "react";
import { Description } from "../../components/description";
import { DateField } from "../../components/inputs";
import { repeatName } from "../../components/repeat-field";
import {
  Pin,
  X,
  List,
  User,
  Clock3,
  Bell,
  CalendarDays,
  Ellipsis,
  Pencil,
} from "lucide-react";
import { Grip, type useDesktop } from "../../components/desktop";
import { words } from "../../lib/data";
import type { Card, Language } from "../../../../packages/contracts";
import {
  InlineDescription,
  InlineTags,
  InlineTitle,
} from "./card-inline-fields";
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
  folder,
  modified,
  reminderTime,
  mark,
  star,
  steps,
  attachments,
  similar,
  links,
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
        {t[x.type]}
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
        <InlineTags
          tags={x.tags ?? []}
          ru={ru}
          onTag={onTag}
          onChange={(tags) => onCommit({ ...x, tags })}
        />
        <InlineDescription
          body={x.body}
          markdown={x.bodyFormat === "markdown"}
          placeholder={t[24]}
          ru={ru}
          cards={cards}
          currentCardId={x.id}
          onOpenCard={onOpenCard}
          onSave={(body) => onCommit({ ...x, body })}
          renderView={
            <Description
              body={x.body}
              markdown={x.bodyFormat === "markdown"}
              placeholder={t[24]}
              ru={ru}
              cards={cards}
              currentCardId={x.id}
              onOpenCard={onOpenCard}
            />
          }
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
              [List, 18, folder],
              [
                User,
                20,
                [x.author === "You" ? t[34] : x.author, x.model]
                  .filter(Boolean)
                  .join(" · "),
              ],
              [Clock3, 52, modified],
              ...(x.remind ? [[Bell, 83, reminderTime(x.remind)]] : []),
            ] as [typeof Bell, number, string][]
          ).map(([Icon, k, v]) => (
            <div key={k}>
              <dt>
                <Icon />
                {t[k]}
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
          {x.type === 31 && (
            <div className="inlineDueRow">
              <dt>
                <CalendarDays />
                {t[21]}
              </dt>
              <dd>
                <DateField
                  label={t[21]}
                  value={x.due || ""}
                  russian={ru}
                  change={(due) => onCommit({ ...x, due })}
                />
              </dd>
            </div>
          )}
        </dl>
        {links}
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
