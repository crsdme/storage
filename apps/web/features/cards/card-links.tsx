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
  const label = ru ? "Добавить ссылку на карточку" : "Link a card";
  return (
    <details className="cardLinks">
      <summary>
        <ChevronRight className="disclosureChevron" />
        <Link2 />
        <span>{ru ? "Ссылки на карточки" : "Card links"}</span>
        <small className="countPill">{ids.length}</small>
      </summary>
      {ids.map((id) => {
        const target = cards.find((item) => item.id === id);
        const title = target
          ? target.name + " · " + pathLabel(target.folder)
          : ru
            ? "Карточка недоступна"
            : "Card unavailable";
        return (
          <button
            type="button"
            key={id}
            aria-label={(ru ? "Убрать ссылку" : "Remove link") + " · " + title}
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
        <small>{ru ? "Нет совпадений" : "No matches"}</small>
      )}
      <div className="linkResults">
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
    <details className="linkGraphWrap">
      <summary>
        <ChevronRight className="disclosureChevron" />
        <GitFork />
        <span>{ru ? "Граф связей" : "Link graph"}</span>
        <small className="countPill">{incoming.length + outgoing.length}</small>
      </summary>
      <svg
        className="linkGraph"
        viewBox={`0 0 340 ${height}`}
        role="img"
        aria-label={ru ? "Граф связей карточки" : "Card link graph"}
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
        {via === "mention" && <small className="wikiMentionTag">[[]]</small>}
      </button>
    );
  }
  return (
    <div className="cardLinks">
      {!!outgoing.length && (
        <section>
          <h4>{ru ? "Ссылки на карточки" : "Card links"}</h4>
          {outgoing.map((entry) =>
            entry.card ? (
              link(entry.card, entry.via, entry.key)
            ) : (
              <small key={entry.key}>
                {ru ? "Карточка недоступна" : "Card unavailable"}
              </small>
            ),
          )}
        </section>
      )}
      {!!incoming.length && (
        <section>
          <h4>{ru ? "Обратные ссылки" : "Backlinks"}</h4>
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
