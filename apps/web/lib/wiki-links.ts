import type { Card } from "../../../packages/contracts";

const WIKI_RE = /\[\[([^[\]\r\n]{1,120})\]\]/g;

export function stripWikiBrackets(text: string): string {
  return text.includes("[[") ? text.replace(WIKI_RE, "$1") : text;
}

export function extractWikiLinks(body: string): string[] {
  if (!body || !body.includes("[[")) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of body.matchAll(WIKI_RE)) {
    const label = match[1].trim();
    const key = label.toLowerCase();
    if (label && !seen.has(key)) {
      seen.add(key);
      out.push(label);
    }
  }
  return out;
}

export function resolveWikiTarget(
  title: string,
  cards: Card[],
  excludeId?: Card["id"],
): Card | undefined {
  const needle = title.trim().toLowerCase();
  if (!needle) return undefined;
  return cards.find(
    (c) => c.id !== excludeId && c.name.trim().toLowerCase() === needle,
  );
}

export function collectOutgoingLinks(card: Card, cards: Card[]) {
  const result: {
    key: string;
    card?: Card;
    label: string;
    via: "link" | "mention";
  }[] = [];
  const seenIds = new Set<Card["id"]>();

  for (const id of card.linkedIds ?? []) {
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const target = cards.find((item) => item.id === id);
    result.push({
      key: "id:" + id,
      card: target,
      label: target?.name ?? "",
      via: "link",
    });
  }

  for (const title of extractWikiLinks(card.body)) {
    const target = resolveWikiTarget(title, cards, card.id);
    if (target) {
      if (seenIds.has(target.id)) continue;
      seenIds.add(target.id);
      result.push({
        key: "wiki:" + target.id,
        card: target,
        label: target.name,
        via: "mention",
      });
    }
  }
  return result;
}

export function collectBacklinks(card: Card, cards: Card[]) {
  const needle = card.name.trim().toLowerCase();
  const result: { card: Card; via: "link" | "mention" }[] = [];
  const seenIds = new Set<Card["id"]>();

  for (const item of cards) {
    if (item.id === card.id) continue;
    if (item.linkedIds?.includes(card.id)) {
      seenIds.add(item.id);
      result.push({ card: item, via: "link" });
      continue;
    }
    if (
      needle &&
      item.body &&
      item.body.includes("[[") &&
      extractWikiLinks(item.body).some((t) => t.toLowerCase() === needle)
    ) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        result.push({ card: item, via: "mention" });
      }
    }
  }
  return result;
}

export function splitWikiSegments(
  text: string,
): ({ kind: "text"; value: string } | { kind: "wiki"; value: string })[] {
  if (!text.includes("[[")) return [{ kind: "text", value: text }];
  const out: (
    | { kind: "text"; value: string }
    | { kind: "wiki"; value: string }
  )[] = [];
  let last = 0;
  for (const match of text.matchAll(WIKI_RE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ kind: "text", value: text.slice(last, index) });
    out.push({ kind: "wiki", value: match[1].trim() });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}

export function rewriteWikiLinksForMarkdown(
  text: string,
  cards: Card[],
  excludeId?: Card["id"],
): string {
  if (!text.includes("[[")) return text;
  // Avoid rewriting inside fenced code blocks.
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(WIKI_RE, (full, raw: string) => {
        const target = resolveWikiTarget(raw, cards, excludeId);
        if (!target) return full;
        const safeLabel = raw.trim().replace(/[[\]]/g, "");
        return `[${safeLabel}](storage-card://${target.id})`;
      });
    })
    .join("");
}
