import type { LabelColor } from "./index";

export const propertyTypes = [
  "text",
  "number",
  "checkbox",
  "select",
  "multi_select",
  "date",
  "url",
  "relation",
  "list",
  "files",
  "color",
  "reminder",
] as const;

export type PropertyType = (typeof propertyTypes)[number];

export type PropertyValue = string | number | boolean | string[] | null;

export type SelectOption = {
  id: string;
  label: string;
  color?: LabelColor;
};

export type PropertyDefinition = {
  id: string;
  name: string;
  type: PropertyType;
  icon?: string;
  color?: string;
  options?: SelectOption[];
  multiple?: boolean;
  defaultValue?: PropertyValue;
};

export type EntityTypeDefinition = {
  id: string;
  name: string;
  icon: string;
  color?: string;
  showCheckbox?: boolean;
  showSteps?: boolean;
  properties: PropertyDefinition[];
  defaultBody?: string;
};

export type LibrarySchema = {
  version: number;
  entityTypes: EntityTypeDefinition[];
};

export function defaultLibrarySchema(lang: "en" | "ru" = "en"): LibrarySchema {
  const ru = lang === "ru";
  return {
    version: 1,
    entityTypes: [
      {
        id: "task",
        name: ru ? "Задача" : "Task",
        icon: "list",
        showCheckbox: true,
        showSteps: true,
        properties: [
          { id: "list", name: ru ? "Список" : "List", type: "list" },
          { id: "done", name: ru ? "Выполнено" : "Done", type: "checkbox", defaultValue: false },
          {
            id: "status",
            name: ru ? "Статус" : "Status",
            type: "select",
            options: [
              { id: "todo", label: ru ? "К выполнению" : "To do", color: "blue" },
              { id: "doing", label: ru ? "В работе" : "In progress", color: "yellow" },
              { id: "done", label: ru ? "Готово" : "Done", color: "green" },
            ],
            defaultValue: "todo",
          },
          { id: "due", name: ru ? "Срок" : "Due date", type: "date" },
          { id: "remind", name: ru ? "Напоминание" : "Reminder", type: "reminder" },
          { id: "tags", name: ru ? "Теги" : "Tags", type: "multi_select", options: [] },
          { id: "color", name: ru ? "Цвет метки" : "Label color", type: "color" },
          { id: "links", name: ru ? "Связи" : "Links", type: "relation" },
          { id: "files", name: ru ? "Файлы" : "Files", type: "files", multiple: true },
        ],
      },
      {
        id: "note",
        name: ru ? "Заметка" : "Note",
        icon: "book",
        properties: [
          { id: "list", name: ru ? "Список" : "List", type: "list" },
          { id: "tags", name: ru ? "Теги" : "Tags", type: "multi_select", options: [] },
          { id: "color", name: ru ? "Цвет метки" : "Label color", type: "color" },
          { id: "links", name: ru ? "Связи" : "Links", type: "relation" },
          { id: "files", name: ru ? "Файлы" : "Files", type: "files", multiple: true },
        ],
      },
      {
        id: "file",
        name: ru ? "Файл" : "File",
        icon: "folder",
        properties: [
          { id: "list", name: ru ? "Список" : "List", type: "list" },
          { id: "files", name: ru ? "Файлы" : "Files", type: "files", multiple: true },
          { id: "tags", name: ru ? "Теги" : "Tags", type: "multi_select", options: [] },
          { id: "color", name: ru ? "Цвет метки" : "Label color", type: "color" },
          { id: "links", name: ru ? "Связи" : "Links", type: "relation" },
        ],
      },
    ],
  };
}

export function resolveEntityTypeId(card: {
  type?: number;
  entityType?: string;
}): string {
  if (card.entityType) return card.entityType;
  if (card.type === 31) return "task";
  if (card.type === 33) return "file";
  return "note";
}
