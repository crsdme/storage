import type { Card, Language } from "../../../packages/contracts";
import {
  fileExtension,
  modifiedRange,
  type SearchFilters,
} from "../../../packages/contracts/search";
import { Choice } from "./inputs";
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
  filters,
  folders,
  authors,
  tags,
  fileTypes,
  invalidRange,
  change,
}: {
  lang: Language;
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
    folder: ru ? "Папка и подпапки" : "Folder and subfolders",
    author: ru ? "Кто создал" : "Created by",
    tag: ru ? "Тег" : "Tag",
    color: ru ? "Цвет метки" : "Label color",
    fileType: ru ? "Тип вложения" : "Attachment type",
    from: ru ? "Изменено с" : "Modified from",
    to: ru ? "Изменено по" : "Modified through",
  };
  const update = (key: keyof SearchFilters, value: string) =>
    change({ ...filters, [key]: value || undefined });
  return (
    <div
      id="search-filters"
      className="searchFilterPanel"
      role="region"
      aria-label={ru ? "Фильтры поиска" : "Search filters"}
    >
      {(
        [
          [
            "folder",
            folders,
            ru ? "Все папки" : "All folders",
            ru ? "Удалённая папка" : "Deleted folder",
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
            />
          </div>
        );
      })}
      {(["from", "to"] as const).map((key) => (
        <label className="searchFilterField" key={key}>
          <span>{labels[key]}</span>
          <input
            type="date"
            value={filters[key] ?? ""}
            onChange={(e) => update(key, e.target.value)}
          />
        </label>
      ))}
      <button type="button" onClick={() => change({})}>
        {ru ? "Сбросить фильтры" : "Clear filters"}
      </button>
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
