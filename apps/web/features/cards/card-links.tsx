import { msg } from "../../locales";
import { useState } from "react";
import { ChevronRight, GitFork, Link2, X } from "lucide-react";
import type { Card } from "../../../../packages/contracts";
import { collectBacklinks, collectOutgoingLinks } from "../../lib/wiki-links";

type Props = {
  card: Card;
  cards: Card[];
  ru: boolean;
  pathLabel: (key: string) => string;
};

export function LinkEditor({
  card,
  cards,
  ru,
  pathLabel,
  change,
}: Props & {
  change: (ids: Card["id"][]) => void;
}) {
  const [query, setQuery] = useState("");
  const ids = card.linkedIds ?? [];
  const term = query.trim().toLowerCase();
  const options = term
    ? cards.filter(
        (item) =>
          item.id !== card.id &&
          !ids.includes(item.id) &&
          (item.name + " " + pathLabel(item.folder))
            .toLowerCase()
            .includes(term),
      )
    : [];
  const label = msg(ru).cardsLinkACard;
  return (
    <details className="cardLinks group [&_input]:mt-1.5 [&_input]:w-full [&_input]:p-2 [&_button]:w-full [&_button]:h-auto [&_button]:p-1.5 [&_button]:justify-between [&_button]:text-left [&_button_span]:whitespace-normal [&_button_span]:[overflow-wrap:anywhere]">
      <summary className="flex items-center gap-[7px] list-none [&::-webkit-details-marker]:hidden cursor-pointer text-[13px] font-medium text-fg-soft py-[7px] px-2 -mx-2 rounded-[7px] select-none transition-colors hover:bg-hover hover:text-fg">
        <ChevronRight className="w-3.5 h-3.5 text-muted transition-transform duration-150 group-open:rotate-90" />
        <Link2 className="w-3.5 h-3.5 text-muted" />
        <span>{msg(ru).cardsCardLinks}</span>
        <small className="ml-auto text-[11px] tabular-nums py-px px-[7px] rounded-full bg-chip text-muted">{ids.length}</small>
      </summary>
      {ids.map((id) => {
        const target = cards.find((item) => item.id === id);
        const title = target
          ? target.name + " · " + pathLabel(target.folder)
          : msg(ru).cardsCardUnavailable;
        return (
          <button
            type="button"
            key={id}
            aria-label={(msg(ru).cardsRemoveLink) + " · " + title}
            onClick={() => change(ids.filter((key) => key !== id))}
          >
            <span>{title}</span>
            <X />
          </button>
        );
      })}
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
      />
      {term && !options.length && (
        <small>{msg(ru).viewsNoMatches}</small>
      )}
      <div className="max-h-[180px] overflow-y-auto">
        {options.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              change([...ids, item.id]);
              setQuery("");
            }}
          >
            <span>
              {item.name} · {pathLabel(item.folder)}
            </span>
          </button>
        ))}
      </div>
    </details>
  );
}

function clipLabel(text: string, max = 18) {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

function LinkGraph({
  card,
  incoming,
  outgoing,
  ru,
  open,
}: {
  card: Card;
  incoming: Card[];
  outgoing: Card[];
  ru: boolean;
  open: (card: Card) => void;
}) {
  const left = incoming.slice(0, 6);
  const right = outgoing.slice(0, 6);
  const rows = Math.max(left.length, right.length, 1);
  const height = Math.max(88, rows * 34 + 24);
  const cy = height / 2;
  const cx = 170;

  const yPos = (idx: number, total: number) =>
    total <= 1 ? cy : 22 + (idx * (height - 44)) / (total - 1);

  return (
    <details className="mt-2.5 group">
      <summary className="flex items-center gap-[7px] list-none [&::-webkit-details-marker]:hidden cursor-pointer text-[13px] font-medium text-fg-soft py-[7px] px-2 -mx-2 rounded-[7px] select-none transition-colors hover:bg-hover hover:text-fg">
        <ChevronRight className="w-3.5 h-3.5 text-muted transition-transform duration-150 group-open:rotate-90" />
        <GitFork className="w-3.5 h-3.5 text-muted" />
        <span>{msg(ru).cardsLinkGraph}</span>
        <small className="ml-auto text-[11px] tabular-nums py-px px-[7px] rounded-full bg-chip text-muted">{incoming.length + outgoing.length}</small>
      </summary>
      <svg
        className="w-full h-auto mt-2 rounded-lg border border-edge bg-surface [&_line]:stroke-[var(--edge-strong)] [&_line]:stroke-[1.2] [&_.graphNode]:cursor-pointer [&_.graphNode_rect]:fill-[var(--surface-2)] [&_.graphNode_rect]:stroke-[var(--edge)] [&_.graphNode:hover_rect]:stroke-[var(--edge-strong)] [&_.graphNode_text]:fill-[var(--fg-soft)] [&_.graphNode_text]:text-[10px] [&_.graphNodeCenter_rect]:fill-[var(--active-bg)] [&_.graphNodeCenter_rect]:stroke-[var(--edge-strong)] [&_.graphNodeCenter_text]:fill-[var(--fg)] [&_.graphNodeCenter_text]:text-[10.5px] [&_.graphNodeCenter_text]:font-semibold"
        viewBox={`0 0 340 ${height}`}
        role="img"
        aria-label={msg(ru).cardsCardLinkGraph}
      >
        {left.map((item, idx) => {
          const y = yPos(idx, left.length);
          return (
            <g key={"in-" + item.id}>
              <line x1="108" y1={y} x2={cx - 48} y2={cy} className="graphEdge" />
              <g
                className="graphNode"
                role="button"
                tabIndex={0}
                onClick={() => open(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open(item);
                  }
                }}
              >
                <rect x="4" y={y - 12} width="104" height="24" rx="6" />
                <text x="56" y={y + 4} textAnchor="middle">
                  {clipLabel(item.name, 14)}
                </text>
              </g>
            </g>
          );
        })}
        {right.map((item, idx) => {
          const y = yPos(idx, right.length);
          return (
            <g key={"out-" + item.id}>
              <line x1={cx + 48} y1={cy} x2="232" y2={y} className="graphEdge" />
              <g
                className="graphNode"
                role="button"
                tabIndex={0}
                onClick={() => open(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open(item);
                  }
                }}
              >
                <rect x="232" y={y - 12} width="104" height="24" rx="6" />
                <text x="284" y={y + 4} textAnchor="middle">
                  {clipLabel(item.name, 14)}
                </text>
              </g>
            </g>
          );
        })}
        <g className="graphNodeCenter">
          <rect x={cx - 48} y={cy - 14} width="96" height="28" rx="7" />
          <text x={cx} y={cy + 4} textAnchor="middle">
            {clipLabel(card.name, 13)}
          </text>
        </g>
      </svg>
    </details>
  );
}

export function CardLinks({
  card,
  cards,
  ru,
  pathLabel,
  open,
}: Props & { open: (card: Card) => void }) {
  const outgoing = collectOutgoingLinks(card, cards);
  const incoming = collectBacklinks(card, cards);
  if (!outgoing.length && !incoming.length) return null;

  const resolvedOutgoing = outgoing
    .map((entry) => entry.card)
    .filter((item): item is Card => !!item);

  function link(item: Card, via: "link" | "mention", key?: string) {
    return (
      <button key={key ?? item.id} type="button" onClick={() => open(item)}>
        <span>
          {item.name} · {pathLabel(item.folder)}
        </span>
        {via === "mention" && <small className="ml-auto text-[10.5px] text-muted font-mono">[[]]</small>}
      </button>
    );
  }
  return (
    <div className="[&_button]:w-full [&_button]:h-auto [&_button]:p-1.5 [&_button]:justify-between [&_button]:text-left [&_button_span]:whitespace-normal [&_button_span]:[overflow-wrap:anywhere]">
      {!!outgoing.length && (
        <section>
          <h4>{msg(ru).cardsCardLinks}</h4>
          {outgoing.map((entry) =>
            entry.card ? (
              link(entry.card, entry.via, entry.key)
            ) : (
              <small key={entry.key}>
                {msg(ru).cardsCardUnavailable}
              </small>
            ),
          )}
        </section>
      )}
      {!!incoming.length && (
        <section>
          <h4>{msg(ru).cardsBacklinks}</h4>
          {incoming.map((entry) => link(entry.card, entry.via))}
        </section>
      )}
      {(resolvedOutgoing.length > 0 || incoming.length > 0) && (
        <LinkGraph
          card={card}
          incoming={incoming.map((e) => e.card)}
          outgoing={resolvedOutgoing}
          ru={ru}
          open={open}
        />
      )}
    </div>
  );
}
