import { msg } from "../locales";
import { memo, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import type { Card } from "../../../packages/contracts";
import { rewriteWikiLinksForMarkdown } from "../lib/wiki-links";

function safeUrl(value: string) {
  if (value.startsWith("storage-card://")) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return undefined;
  }
}

function MarkdownLink({
  href,
  children,
  ru,
  cards,
  onOpenCard,
}: {
  href?: string;
  children: ReactNode;
  ru: boolean;
  cards?: Card[];
  onOpenCard?: (card: Card) => void;
}) {
  const [failed, setFailed] = useState(false);
  if (!href) return <>{children}</>;
  if (href.startsWith("storage-card://")) {
    const id = href.slice("storage-card://".length);
    const target = cards?.find((c) => String(c.id) === id);
    if (!target || !onOpenCard) return <>{children}</>;
    return (
      <button
        type="button"
        className="inline py-px px-[5px] rounded-[5px] bg-accent-soft text-accent font-inherit cursor-pointer hover:opacity-85 hover:underline"
        onClick={() => onOpenCard(target)}
      >
        {children}
      </button>
    );
  }
  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (!window.storageDesktop) return;
          event.preventDefault();
          setFailed(false);
          window.storageDesktop.openExternal(href).catch(() => setFailed(true));
        }}
      >
        {children}
      </a>
      {failed && (
        <small role="status">
          {msg(ru).cardsCouldNotOpenThe}
        </small>
      )}
    </>
  );
}

export const MarkdownBody = memo(function MarkdownBody({
  text,
  ru,
  cards,
  currentCardId,
  onOpenCard,
}: {
  text: string;
  ru: boolean;
  cards?: Card[];
  currentCardId?: Card["id"];
  onOpenCard?: (card: Card) => void;
}) {
  const content =
    cards && onOpenCard
      ? rewriteWikiLinksForMarkdown(text, cards, currentCardId)
      : text;
  return (
    <div className="min-w-0 [overflow-wrap:anywhere] leading-normal [&_p]:my-2 [&_p]:whitespace-normal [&_h1]:mt-3 [&_h1]:mb-1.5 [&_h2]:mt-3 [&_h2]:mb-1.5 [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h4]:mt-3 [&_h4]:mb-1.5 [&_h5]:mt-3 [&_h5]:mb-1.5 [&_h6]:mt-3 [&_h6]:mb-1.5 [&_ul]:ps-6 [&_ol]:ps-6 [&_pre]:overflow-x-auto [&_pre]:p-2 [&_pre]:border [&_pre]:border-edge [&_pre]:rounded-md [&_blockquote]:mx-0 [&_blockquote]:ps-3 [&_blockquote]:border-s-2 [&_blockquote]:border-edge [&_a]:text-[#a8c1ff] [&_a]:underline">
      <Markdown
        skipHtml
        urlTransform={safeUrl}
        components={{
          a: ({ href, children }) => (
            <MarkdownLink
              href={href}
              ru={ru}
              cards={cards}
              onOpenCard={onOpenCard}
            >
              {children}
            </MarkdownLink>
          ),
          img: ({ alt }) => <span>{alt}</span>,
        }}
      >
        {content}
      </Markdown>
    </div>
  );
});
