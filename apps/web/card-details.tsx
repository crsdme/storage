import type React from "react";
import { Description } from "./description";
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
import { Grip, type useDesktop } from "./desktop";
import { words } from "./data";
import type { Card, Language } from "../../packages/contracts";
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
  onPin: () => void;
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
  onPin,
  onClose,
  onEdit,
  moreLabel,
  onMore,
}: Props) {
  const ru = lang === "ru",
    t = words[lang];
  return (
    <aside className="detail" style={{ width: desktop.widths.right }}>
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
      <div className="detailBody">
        <h2>{x.name}</h2>
        <Description
          key={x.id}
          body={x.body}
          markdown={x.bodyFormat === "markdown"}
          placeholder={t[24]}
          ru={ru}
        />
        {steps}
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
