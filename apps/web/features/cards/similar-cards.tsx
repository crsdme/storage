import { msg } from "../../locales";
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
  const m = msg(lang);
  const reasons = {
    title: m.title,
    body: m.description,
    files: m.similarFiles,
  };
  return (
    <details
      className="similarCards"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        <Layers aria-hidden />
        {m.cardsSimilarMaterials}
        <ChevronRight aria-hidden />
      </summary>
      {expanded && !results.length && (
        <small>
          {m.cardsNoSimilarMaterialsFound}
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
