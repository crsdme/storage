import type { Card } from "../../../packages/contracts";

export function duplicateAttachments(cards: readonly Card[]) {
  const counts = new Map<string, number>();
  for (const card of cards)
    for (const { hash } of card.files)
      if (hash) counts.set(hash, (counts.get(hash) ?? 0) + 1);

  const matches = new Map<Card["id"], string>();
  for (const card of cards) {
    const labels: string[] = [];
    for (const { hash, name } of card.files) {
      if (!hash) continue;
      const count = counts.get(hash) ?? 0;
      if (count > 1) labels.push(`×${count} · ${hash.slice(0, 8)} · ${name}`);
    }
    if (labels.length) matches.set(card.id, labels.join(" / "));
  }
  return matches;
}
