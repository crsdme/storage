export const listViewKinds = ["list", "table", "board", "gallery"] as const;
export type ListViewKind = (typeof listViewKinds)[number];

export type ListViewDueFilter = "today" | "overdue" | "upcoming" | "none";

export type ListViewDefinition = {
  id: string;
  name: string;
  kind: ListViewKind;
  entityTypeId?: string;
  folderFilter?: string;
  dueFilter?: ListViewDueFilter;
  groupBy?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  visibleProps?: string[];
};

export type ListViewsMap = Record<string, ListViewDefinition[]>;

export function defaultListViews(lang: "en" | "ru" = "en"): ListViewDefinition[] {
  const ru = lang === "ru";
  return [
    { id: "default-list", name: ru ? "Список" : "List", kind: "list" },
    { id: "default-table", name: ru ? "Таблица" : "Table", kind: "table" },
  ];
}
