import { RotateCcw } from "lucide-react";
import type { Card, Language } from "../../../packages/contracts";
import {
  fileExtension,
  modifiedRange,
  type SearchFilters,
} from "../../../packages/contracts/search";
import { Choice, DateField } from "./inputs";
import { labelColors } from "../../../packages/contracts";
import { colorName } from "./color-label";

export function searchFilterMatch(
  card: Card,
  filters: SearchFilters,
  range: ReturnType<typeof modifiedRange>,
  withinFolder: (folder: string) => boolean,
) {
  return (
    (!filters.folder || withinFolder(card.folder)) &&
    (!filters.author || card.author === filters.author) &&
    (!filters.tag || card.tags?.includes(filters.tag)) &&
    (!filters.color || card.color === filters.color) &&
    (!filters.status || (filters.status === "done" ? !!card.done : !card.done)) &&
    (!filters.fileType ||
      card.files.some(
        (file) => fileExtension(file.name) === filters.fileType,
      )) &&
    (range.from === null ||
      (card.time !== undefined && card.time >= range.from)) &&
    (range.until === null ||
      (card.time !== undefined && card.time < range.until))
  );
}

export function SearchFilterPanel({
  lang,
  filter,
  onFilterChange,
  filters,
  folders,
  authors,
  tags,
  fileTypes,
  invalidRange,
  change,
}: {
  lang: Language;
  filter?: number;
  onFilterChange?: (next: number) => void;
  filters: SearchFilters;
  folders: [string, string][];
  authors: [string, string][];
  tags: string[];
  fileTypes: [string, string][];
  invalidRange: boolean;
  change: (filters: SearchFilters) => void;
}) {
  const ru = lang === "ru";
  const labels = {
    status: ru ? "Статус" : "Status",
    folder: ru ? "Список" : "List",
    author: ru ? "Кто создал" : "Created by",
    tag: ru ? "Тег" : "Tag",
    color: ru ? "Цвет метки" : "Label color",
    fileType: ru ? "Тип вложения" : "Attachment type",
    from: ru ? "Изменено с" : "Modified from",
    to: ru ? "Изменено по" : "Modified through",
  };
  const update = (key: keyof SearchFilters, value: string) =>
    change({ ...filters, [key]: value || undefined });
  const hasAny =
    Object.values(filters).some(Boolean) ||
    (filter !== undefined && filter !== 9);
  return (
    <div
      id="search-filters"
      className="searchFilterPanel"
      role="region"
      aria-label={ru ? "Фильтры поиска" : "Search filters"}
    >
      <div className="searchFilterHead">
        <b>{ru ? "Фильтры" : "Filters"}</b>
        {hasAny && (
          <button
            type="button"
            className="searchFilterClear"
            onClick={() => {
              change({});
              onFilterChange?.(9);
            }}
          >
            <RotateCcw />
            {ru ? "Сбросить" : "Clear"}
          </button>
        )}
      </div>
      {onFilterChange && filter !== undefined && (
        <div className="searchFilterField">
          <span>{ru ? "Тип" : "Type"}</span>
          <Choice
            label={ru ? "Тип" : "Type"}
            value={String(filter)}
            options={[
              ["9", ru ? "Все" : "All"],
              ["32", ru ? "Заметки" : "Notes"],
              ["31", ru ? "Задачи" : "Tasks"],
              ["33", ru ? "Файлы" : "Files"],
            ]}
            change={(v) => onFilterChange(Number(v))}
            align="end"
          />
        </div>
      )}
      {(
        [
          [
            "status",
            [
              ["open", ru ? "Активные" : "Open"],
              ["done", ru ? "Завершённые" : "Completed"],
            ] as [string, string][],
            ru ? "Все статусы" : "All statuses",
            "",
          ],
          [
            "folder",
            folders,
            ru ? "Все списки" : "All lists",
            ru ? "Удалённый список" : "Deleted list",
          ],
          [
            "author",
            authors,
            ru ? "Все авторы" : "All creators",
            filters.author || "",
          ],
          [
            "tag",
            tags.map((tag): [string, string] => [tag, "#" + tag]),
            ru ? "Все теги" : "All tags",
            "#" + filters.tag,
          ],
          [
            "color",
            labelColors.map((key): [string, string] => [
              key,
              colorName(key, ru),
            ]),
            ru ? "Все цвета" : "All colors",
            "",
          ],
          [
            "fileType",
            fileTypes,
            ru ? "Все типы" : "All types",
            "." + filters.fileType,
          ],
        ] as const
      ).map(([key, entries, all, missing]) => {
        const value = filters[key] ?? "";
        const options: [string, string][] = [["", all], ...entries];
        if (value && !entries.some(([id]) => id === value))
          options.push([value, missing]);
        return (
          <div className="searchFilterField" key={key}>
            <span>{labels[key]}</span>
            <Choice
              label={labels[key]}
              value={value}
              options={options}
              change={(v) => update(key, v)}
              folder={key === "folder"}
              align="end"
            />
          </div>
        );
      })}
      {(["from", "to"] as const).map((key) => (
        <div className="searchFilterField searchFilterDate" key={key}>
          <DateField
            label={labels[key]}
            value={filters[key] ?? ""}
            change={(v) => update(key, v)}
            russian={ru}
          />
        </div>
      ))}
      {invalidRange && (
        <small role="alert">
          {ru
            ? "Начальная дата должна быть не позже конечной."
            : "The start date must be on or before the end date."}
        </small>
      )}
    </div>
  );
}
