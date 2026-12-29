import { normalizeTags } from "../../../packages/contracts/tags";

function formatLocalDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(base: Date, days: number) {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return formatLocalDay(next);
}

export type ParsedQuickInput = {
  name: string;
  tags: string[];
  due?: string;
};

export function parseQuickInput(
  raw: string,
  baseDate = new Date(),
): ParsedQuickInput {
  const trimmed = raw.trim();
  if (!trimmed) return { name: "", tags: [] };

  const rawTags: string[] = [];
  let due: string | undefined;
  const kept: string[] = [];

  for (const token of trimmed.split(/\s+/)) {
    const tagMatch = /^#([\p{L}\p{N}_-]{1,40})$/u.exec(token);
    if (tagMatch) {
      rawTags.push(tagMatch[1]);
      continue;
    }

    const lower = token.toLowerCase();
    if (!due) {
      if (lower === "today" || lower === "сегодня") {
        due = addDays(baseDate, 0);
        continue;
      }
      if (lower === "tomorrow" || lower === "завтра") {
        due = addDays(baseDate, 1);
        continue;
      }
      if (lower === "послезавтра") {
        due = addDays(baseDate, 2);
        continue;
      }
      const rel = /^\+(\d{1,3})([dwдн])$/i.exec(lower);
      if (rel) {
        const amount = Number(rel[1]);
        const unit = rel[2].toLowerCase();
        const days = unit === "w" || unit === "н" ? amount * 7 : amount;
        due = addDays(baseDate, days);
        continue;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(token)) {
        const [y, m, d] = token.split("-").map(Number);
        const check = new Date(y, m - 1, d);
        if (
          check.getFullYear() === y &&
          check.getMonth() === m - 1 &&
          check.getDate() === d
        ) {
          due = token;
          continue;
        }
      }
    }

    kept.push(token);
  }

  const name = kept.join(" ").trim();
  if (!name) {
    return { name: trimmed, tags: [] };
  }
  return {
    name,
    tags: normalizeTags(rawTags),
    ...(due ? { due } : {}),
  };
}
