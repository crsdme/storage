import { useState as use } from "react";
import { Link2 } from "lucide-react";
import type { Card } from "../../../packages/contracts";
import { resolveWikiTarget, splitWikiSegments } from "../lib/wiki-links";
import { MarkdownBody } from "./markdown-body";

export function Description({
  body,
  placeholder,
  markdown,
  ru,
  cards,
  currentCardId,
  onOpenCard,
}: {
  body: string;
  placeholder: string;
  markdown?: boolean;
  ru: boolean;
  cards?: Card[];
  currentCardId?: Card["id"];
  onOpenCard?: (card: Card) => void;
}) {
  const [status, setStatus] = use("idle");
  const renderPlain = (text: string) => {
    if (!text) return <p>{placeholder}</p>;
    if (!cards || !onOpenCard || !text.includes("[[")) return <p>{text}</p>;
    return (
      <p>
        {splitWikiSegments(text).map((seg, idx) => {
          if (seg.kind === "text") return <span key={idx}>{seg.value}</span>;
          const target = resolveWikiTarget(seg.value, cards, currentCardId);
          return target ? (
            <button
              key={idx}
              type="button"
              className="wikiLink"
              onClick={() => onOpenCard(target)}
            >
              {seg.value}
            </button>
          ) : (
            <span
              key={idx}
              className="wikiLinkMissing"
              title={ru ? "Карточка не найдена" : "Card not found"}
            >
              [[{seg.value}]]
            </span>
          );
        })}
      </p>
    );
  };
  const render = (text: string) =>
    markdown && text ? (
      <MarkdownBody
        text={text}
        ru={ru}
        cards={cards}
        currentCardId={currentCardId}
        onOpenCard={onOpenCard}
      />
    ) : (
      renderPlain(text)
    );
  const last = body.trimEnd().split("\n").at(-1)?.trim() || "";
  const thread =
    /^\[([^\]\r\n]{1,240})\]\(t3-thread:\/\/v2\/[a-z0-9_-]{1,100}\/[a-z0-9_-]{1,100}\)$/i.exec(
      last,
    );
  if (!thread) return render(body);
  const intro = body.trimEnd().split("\n").slice(0, -1).join("\n").trimEnd();
  return (
    <>
      {intro && render(intro)}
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
