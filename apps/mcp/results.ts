import type { Card } from "../../packages/contracts";

const fits = (value: unknown) =>
  Buffer.byteLength(JSON.stringify(value)) <= 4096;
export type Page = {
  offset?: number;
  limit?: number;
  field?: "body" | "steps" | "files";
};
type ReadCard = Omit<Card, "files"> & { files: string[] };
const oversized = "Result too large. / Результат слишком большой.";
type Row = Record<string, unknown>;

function list(rows: Row[], offset: number, limit: number, budget: number) {
  const page = rows.slice(offset, offset + limit);
  while (page.length) {
    const nextOffset = offset + page.length;
    if (nextOffset < rows.length)
      page[page.length - 1] = { ...page[page.length - 1], nextOffset };
    if (Buffer.byteLength(JSON.stringify(page)) <= budget) break;
    if (page.length === 1) throw Error(oversized);
    page.pop();
  }
  return page;
}

function read(card: ReadCard, { field = "body", offset = 0 }: Page) {
  const { body, files, steps = [], ...meta } = card;
  if (
    field === "body" &&
    !offset &&
    body.length <= 1000 &&
    files.length <= 5 &&
    steps.length <= 5 &&
    fits(card)
  )
    return card;
  if (field !== "body") {
    const rows = field === "files" ? files : steps;
    const page = rows.slice(offset, offset + 5);
    while (true) {
      const end = offset + page.length;
      const result = {
        id: card.id,
        [field]: page,
        nextOffset: end < rows.length ? end : undefined,
      };
      if (fits(result)) return result;
      if (page.length <= 1) throw Error(oversized);
      page.pop();
    }
  }
  const info = offset
    ? { id: card.id }
    : { ...meta, fileCount: files.length, stepCount: steps.length };
  let end = Math.min(offset + 1000, body.length);
  while (true) {
    // A continuation must never split a UTF-16 surrogate pair.
    if (end < body.length && /[\uD800-\uDBFF]/.test(body[end - 1])) end--;
    const result = {
      ...info,
      body: body.slice(offset, end),
      nextOffset: end < body.length ? end : undefined,
    };
    if (end <= offset && end < body.length) throw Error(oversized);
    if (fits(result)) return result;
    if (end <= offset + 1) throw Error(oversized);
    end = offset + Math.floor((end - offset) / 2);
  }
}

export function compactResult(
  op: string,
  value: unknown,
  args: Page,
  budget = 4096,
) {
  if (op === "read") return read(value as ReadCard, args);
  if (Array.isArray(value))
    return list(value, args.offset ?? 0, args.limit ?? 5, budget);
  if (!fits(value)) throw Error(oversized);
  return value;
}
