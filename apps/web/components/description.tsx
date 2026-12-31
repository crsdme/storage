import { msg } from "../locales";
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
              className="inline py-px px-[5px] rounded-[5px] bg-accent-soft text-accent font-inherit cursor-pointer hover:opacity-85 hover:underline"
              onClick={() => onOpenCard(target)}
            >
              {seg.value}
            </button>
          ) : (
            <span
              key={idx}
              className="text-muted opacity-75"
              title={msg(ru).cardsCardNotFound}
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
        className="threadLink w-full bg-[#ffffff06] p-2.5 border border-edge [overflow-wrap:anywhere] text-[13px] [&_svg]:text-accent [&_small]:block [&_small]:mt-1"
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
              ? msg(ru).cardsCopied
              : msg(ru).cardsCopyT3ThreadLink}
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
