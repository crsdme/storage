import { useState } from "react";
import { Link2, X } from "lucide-react";
import type { Card } from "../../../../packages/contracts";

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
        <Link2 /> {ru ? "Ссылки на карточки" : "Card links"} ({ids.length})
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

export function CardLinks({
  card,
  cards,
  ru,
  pathLabel,
  open,
}: Props & { open: (card: Card) => void }) {
  const outgoing = card.linkedIds ?? [];
  const incoming = cards.filter((item) => item.linkedIds?.includes(card.id));
  if (!outgoing.length && !incoming.length) return null;
  function link(item: Card) {
    return (
      <button key={item.id} type="button" onClick={() => open(item)}>
        <span>
          {item.name} · {pathLabel(item.folder)}
        </span>
      </button>
    );
  }
  return (
    <div className="cardLinks">
      {!!outgoing.length && (
        <section>
          <h4>{ru ? "Ссылки на карточки" : "Card links"}</h4>
          {outgoing.map((id) => {
            const target = cards.find((item) => item.id === id);
            return target ? (
              link(target)
            ) : (
              <small key={id}>
                {ru ? "Карточка недоступна" : "Card unavailable"}
              </small>
            );
          })}
        </section>
      )}
      {!!incoming.length && (
        <section>
          <h4>{ru ? "Обратные ссылки" : "Backlinks"}</h4>
          {incoming.map(link)}
        </section>
      )}
    </div>
  );
}
