import { useMemo, useState } from "react";
import type { Card, Language } from "../../../../packages/contracts";
import { similarCards } from "../../lib/similarity";
import { ChevronRight, Layers } from "lucide-react";

export function SimilarCards({
  card,
  cards,
  lang,
  pathLabel,
  open,
}: {
  card: Card;
  cards: readonly Card[];
  lang: Language;
  pathLabel: (folder: string) => string;
  open: (card: Card) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const results = useMemo(
    () => (expanded ? similarCards(card, cards) : []),
    [expanded, card, cards],
  );
  const ru = lang === "ru";
  const reasons = ru
    ? { title: "Название", body: "Описание", files: "Имена файлов" }
    : { title: "Title", body: "Description", files: "File names" };
  return (
    <details
      className="similarCards"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        <Layers aria-hidden />
        {ru ? "Похожие материалы" : "Similar materials"}
        <ChevronRight aria-hidden />
      </summary>
      {expanded && !results.length && (
        <small>
          {ru ? "Похожих материалов не найдено" : "No similar materials found"}
        </small>
      )}
      {results.map(({ card: match, field }) => (
        <button key={match.id} onClick={() => open(match)}>
          <span>{match.name}</span>
          <small>
            {reasons[field]} · {pathLabel(match.folder)}
          </small>
        </button>
      ))}
    </details>
  );
}
