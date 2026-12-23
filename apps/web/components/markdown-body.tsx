import { memo, useState, type ReactNode } from "react";
import Markdown from "react-markdown";

function webUrl(value: string) {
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
}: {
  href?: string;
  children: ReactNode;
  ru: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!href) return <>{children}</>;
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
          {ru ? "Не удалось открыть ссылку." : "Could not open the link."}
        </small>
      )}
    </>
  );
}

export const MarkdownBody = memo(function MarkdownBody({
  text,
  ru,
}: {
  text: string;
  ru: boolean;
}) {
  return (
    <div className="markdownBody">
      <Markdown
        skipHtml
        urlTransform={webUrl}
        components={{
          a: ({ href, children }) => (
            <MarkdownLink href={href} ru={ru}>
              {children}
            </MarkdownLink>
          ),
          img: ({ alt }) => <span>{alt}</span>,
        }}
      >
        {text}
      </Markdown>
    </div>
  );
});
