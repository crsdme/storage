import type { Card } from "../../../packages/contracts";

function terms(text: string) {
  return new Set(
    text
      .slice(0, 8000)
      .normalize("NFC")
      .toLowerCase()
      .replaceAll("ё", "е")
      .match(/[\p{L}\p{N}]{2,}/gu) ?? [],
  );
}

function fields(card: Card) {
  return {
    title: terms(card.name),
    body: terms(card.body),
    files: terms(
      card.files.map((file) => file.name.replace(/\.[^.]+$/, "")).join(" "),
    ),
  };
}

type Field = keyof ReturnType<typeof fields>;

export function similarCards(source: Card, cards: readonly Card[]) {
  const hashes = new Set(source.files.map((file) => file.hash).filter(Boolean));
  const reference = fields(source);
  const matches: { card: Card; field: Field; score: number }[] = [];
  for (const card of cards) {
    if (
      card.id === source.id ||
      card.files.some((file) => file.hash && hashes.has(file.hash))
    )
      continue;
    const candidate = fields(card);
    let best: Field | undefined;
    let score = 0;
    for (const field of ["title", "body", "files"] as const) {
      const a = reference[field],
        b = candidate[field];
      let common = 0;
      for (const word of b) if (a.has(word)) common++;
      if (common < (field === "body" ? 4 : 2)) continue;
      const dice = (2 * common) / (a.size + b.size);
      if (dice >= 0.6 && dice > score) {
        best = field;
        score = dice;
      }
    }
    if (best) matches.push({ card, field: best, score });
  }
  return matches
    .sort(
      (a, b) => b.score - a.score || (b.card.time ?? 0) - (a.card.time ?? 0),
    )
    .slice(0, 5);
}
