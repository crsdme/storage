import { msg } from "../locales";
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
    status: msg(ru).viewsStatus,
    folder: msg(ru).fileViewList,
    author: msg(ru).viewsCreatedBy,
    tag: msg(ru).viewsTag,
    color: msg(ru).cardsLabelColor,
    fileType: msg(ru).viewsAttachmentType,
    from: msg(ru).viewsModifiedFrom,
    to: msg(ru).viewsModifiedThrough,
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
      aria-label={msg(ru).searchFilters}
    >
      <div className="searchFilterHead">
        <b>{msg(ru).viewsFilters}</b>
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
            {msg(ru).viewsClear}
          </button>
        )}
      </div>
      {onFilterChange && filter !== undefined && (
        <div className="searchFilterField">
          <span>{msg(ru).type}</span>
          <Choice
            label={msg(ru).type}
            value={String(filter)}
            options={[
              ["9", msg(ru).all],
              ["32", msg(ru).notes],
              ["31", msg(ru).tasks],
              ["33", msg(ru).trashFilesSection],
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
              ["open", msg(ru).viewsOpen],
              ["done", msg(ru).viewsCompleted],
            ] as [string, string][],
            msg(ru).viewsAllStatuses,
            "",
          ],
          [
            "folder",
            folders,
            msg(ru).viewsAllLists,
            msg(ru).viewsDeletedList,
          ],
          [
            "author",
            authors,
            msg(ru).viewsAllCreators,
            filters.author || "",
          ],
          [
            "tag",
            tags.map((tag): [string, string] => [tag, "#" + tag]),
            msg(ru).viewsAllTags,
            "#" + filters.tag,
          ],
          [
            "color",
            labelColors.map((key): [string, string] => [
              key,
              colorName(key, ru),
            ]),
            msg(ru).viewsAllColors,
            "",
          ],
          [
            "fileType",
            fileTypes,
            msg(ru).viewsAllTypes,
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
          {msg(ru).viewsTheStartDateMust}
        </small>
      )}
    </div>
  );
}
