import type { LabelColor } from "./index";

export type SearchFilters = {
  folder?: string;
  from?: string;
  to?: string;
  fileType?: string;
  author?: string;
  tag?: string;
  color?: LabelColor;
  status?: "open" | "done";
};

export const searchFilterKeys = [
  "folder",
  "from",
  "to",
  "fileType",
  "author",
  "tag",
  "color",
  "status",
] as const;

export function hasSearchFilters(filters?: SearchFilters) {
  return searchFilterKeys.some((key) => !!filters?.[key]);
}

export function sameSearchFilters(a?: SearchFilters, b?: SearchFilters) {
  return searchFilterKeys.every((key) => (a?.[key] || "") === (b?.[key] || ""));
}

export function fileExtension(name: string) {
  return /[.]([^.]+)$/.exec(name)?.[1].toLowerCase() ?? "";
}

export function modifiedRange(filters?: SearchFilters) {
  const from = filters?.from
    ? new Date(filters.from + "T00:00:00").getTime()
    : null;
  const next = filters?.to ? new Date(filters.to + "T00:00:00") : null;
  const until = next ? next.setDate(next.getDate() + 1) : null;
  return { from, until };
}
