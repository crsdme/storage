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
      className="similarCards group"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="flex items-center gap-2 list-none [&::-webkit-details-marker]:hidden cursor-pointer text-[13px] font-medium py-[9px] px-2 -mx-2 rounded-[var(--radius)] hover:bg-[#ffffff0b] [&_svg:last-child]:ml-auto group-open:[&_svg:last-child]:rotate-90">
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
        <button
          key={match.id}
          className="grid justify-items-start w-full h-auto p-1.5 text-left gap-[3px] [&>*]:max-w-full [&>*]:truncate"
          onClick={() => open(match)}
        >
          <span>{match.name}</span>
          <small>
            {reasons[field]} · {pathLabel(match.folder)}
          </small>
        </button>
      ))}
    </details>
  );
}
