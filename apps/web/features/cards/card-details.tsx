import type React from "react";
import { Description } from "../../components/description";
import { ColorDot } from "../../components/color-label";
import { repeatName } from "../../components/repeat-field";
import {
  Pin,
  X,
  Folder,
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
type Props = {
  card: Card;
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
  onPin: () => void;
  onTag: (tag: string) => void;
  onClose: () => void;
  onEdit: () => void;
  moreLabel: string;
  onMore: React.MouseEventHandler<HTMLButtonElement>;
};
export function CardDetails({
  card: x,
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
  onPin,
  onTag,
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
            className={x.pin ? "blue" : ""}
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
        <h2>
          <ColorDot color={x.color} ru={ru} />
          {x.name}
        </h2>
        {!!x.tags?.length && (
          <div className="tagList">
            {x.tags.map((tag) => (
              <button key={tag} onClick={() => onTag(tag)}>
                #{tag}
              </button>
            ))}
          </div>
        )}
        <Description
          body={x.body}
          markdown={x.bodyFormat === "markdown"}
          placeholder={t[24]}
          ru={ru}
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
              [Folder, 18, folder],
              [
                User,
                20,
                [x.author === "You" ? t[34] : x.author, x.model]
                  .filter(Boolean)
                  .join(" · "),
              ],
              [Clock3, 52, modified],
              ...(x.remind ? [[Bell, 83, reminderTime(x.remind)]] : []),
              ...(x.type === 31
                ? [
                    [
                      CalendarDays,
                      21,
                      x.due
                        ? new Date(x.due + "T12:00").toLocaleDateString(lang, {
                            dateStyle: "medium",
                          })
                        : t[71],
                    ],
                  ]
                : []),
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
        </dl>
        {links}
        {similar}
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
