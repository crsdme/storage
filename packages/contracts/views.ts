export const listViewKinds = [
  "list",
  "table",
  "board",
  "gallery",
  "calendar",
] as const;
export type ListViewKind = (typeof listViewKinds)[number];

export type ListViewDueFilter = "today" | "overdue" | "upcoming" | "none";
export type ListViewStatusFilter = "open" | "done";

export type ListViewDefinition = {
  id: string;
  name: string;
  kind: ListViewKind;
  entityTypeId?: string;
  /** undefined = current list, "__all__" = all lists, "inbox" = Unsorted, or folder ID */
  folderFilter?: string;
  dueFilter?: ListViewDueFilter;
  starOnly?: boolean;
  statusFilter?: ListViewStatusFilter;
  tagFilter?: string;
  /** "any" | "image" | "pdf" | custom extension without dot */
  fileFilter?: string;
  showTodaySummary?: boolean;
  groupBy?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  visibleProps?: string[];
};

export type ListViewsMap = Record<string, ListViewDefinition[]>;

export type ListPreset = {
  id: string;
  name: string;
  icon: string;
  color: string;
  views: ListViewDefinition[];
};

export function defaultListViews(lang: "en" | "ru" = "en"): ListViewDefinition[] {
  const ru = lang === "ru";
  return [
    { id: "default-list", name: ru ? "Список" : "List", kind: "list" },
    { id: "default-table", name: ru ? "Таблица" : "Table", kind: "table" },
  ];
}

export function listPresets(lang: "en" | "ru" = "en"): ListPreset[] {
  const ru = lang === "ru";
  return [
    {
      id: "today",
      name: ru ? "Сегодня" : "Today",
      icon: "Sun",
      color: "#f59e0b",
      views: [
        {
          id: "preset-today-list",
          name: ru ? "Список" : "List",
          kind: "list",
          folderFilter: "__all__",
          dueFilter: "today",
          showTodaySummary: true,
        },
        {
          id: "preset-today-table",
          name: ru ? "Таблица" : "Table",
          kind: "table",
          folderFilter: "__all__",
          dueFilter: "today",
        },
      ],
    },
    {
      id: "important",
      name: ru ? "Важное" : "Important",
      icon: "Star",
      color: "#eab308",
      views: [
        {
          id: "preset-important-list",
          name: ru ? "Список" : "List",
          kind: "list",
          folderFilter: "__all__",
          starOnly: true,
        },
        {
          id: "preset-important-table",
          name: ru ? "Таблица" : "Table",
          kind: "table",
          folderFilter: "__all__",
          starOnly: true,
        },
      ],
    },
    {
      id: "tasks",
      name: ru ? "Задачи" : "Tasks",
      icon: "CheckSquare",
      color: "#3b82f6",
      views: [
        {
          id: "preset-tasks-list",
          name: ru ? "Список" : "List",
          kind: "list",
          folderFilter: "__all__",
          entityTypeId: "task",
        },
        {
          id: "preset-tasks-board",
          name: ru ? "Канбан" : "Kanban",
          kind: "board",
          folderFilter: "__all__",
          entityTypeId: "task",
          groupBy: "done",
        },
        {
          id: "preset-tasks-table",
          name: ru ? "Таблица" : "Table",
          kind: "table",
          folderFilter: "__all__",
          entityTypeId: "task",
        },
      ],
    },
    {
      id: "board",
      name: ru ? "Доска" : "Board",
      icon: "Columns3",
      color: "#8b5cf6",
      views: [
        {
          id: "preset-board-kanban",
          name: ru ? "Канбан" : "Kanban",
          kind: "board",
          folderFilter: "__all__",
          entityTypeId: "task",
          groupBy: "done",
        },
        {
          id: "preset-board-list",
          name: ru ? "Список" : "List",
          kind: "list",
          folderFilter: "__all__",
          entityTypeId: "task",
        },
      ],
    },
    {
      id: "calendar",
      name: ru ? "Календарь" : "Calendar",
      icon: "Calendar",
      color: "#ec4899",
      views: [
        {
          id: "preset-calendar-month",
          name: ru ? "Календарь" : "Calendar",
          kind: "calendar",
          folderFilter: "__all__",
        },
        {
          id: "preset-calendar-upcoming",
          name: ru ? "Предстоящие" : "Upcoming",
          kind: "list",
          folderFilter: "__all__",
          dueFilter: "upcoming",
        },
      ],
    },
    {
      id: "notes",
      name: ru ? "Заметки" : "Notes",
      icon: "FileText",
      color: "#10b981",
      views: [
        {
          id: "preset-notes-list",
          name: ru ? "Список" : "List",
          kind: "list",
          folderFilter: "__all__",
          entityTypeId: "note",
        },
        {
          id: "preset-notes-gallery",
          name: ru ? "Галерея" : "Gallery",
          kind: "gallery",
          folderFilter: "__all__",
          entityTypeId: "note",
        },
      ],
    },
    {
      id: "images",
      name: ru ? "С картинками" : "With images",
      icon: "Image",
      color: "#06b6d4",
      views: [
        {
          id: "preset-images-gallery",
          name: ru ? "Галерея" : "Gallery",
          kind: "gallery",
          folderFilter: "__all__",
          fileFilter: "image",
        },
      ],
    },
    {
      id: "pdfs",
      name: ru ? "С PDF" : "With PDFs",
      icon: "BookOpen",
      color: "#f97316",
      views: [
        {
          id: "preset-pdfs-list",
          name: ru ? "Список" : "List",
          kind: "list",
          folderFilter: "__all__",
          fileFilter: "pdf",
        },
      ],
    },
  ];
}
