import React, { useState as use } from "react";
import {
  Link2,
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
function Description({
  body,
  placeholder,
  ru,
}: {
  body: string;
  placeholder: string;
  ru: boolean;
}) {
  const [status, setStatus] = use("idle");
  const last = body.trimEnd().split("\n").at(-1)?.trim() || "";
  const thread =
    /^\[([^\]\r\n]{1,240})\]\(t3-thread:\/\/v2\/[a-z0-9_-]{1,100}\/[a-z0-9_-]{1,100}\)$/i.exec(
      last,
    );
  if (!thread) return <p>{body || placeholder}</p>;
  const intro = body.trimEnd().slice(0, -last.length).trimEnd();
  return (
    <>
      {intro && <p>{intro}</p>}
      <button
        type="button"
        className="threadLink"
        title={last}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(last);
            setStatus("copied");
          } catch {
            setStatus("select");
          }
        }}
      >
        <Link2 />
        <span>
          {thread[1]}
          <small>
            {status === "copied"
              ? ru
                ? "Скопировано"
                : "Copied"
              : ru
                ? "Копировать ссылку T3"
                : "Copy T3 thread link"}
          </small>
        </span>
      </button>
      {status === "select" && (
        <input
          aria-label="T3"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={last}
        />
      )}
    </>
  );
}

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
        <Description key={x.id} body={x.body} placeholder={t[24]} ru={ru} />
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
