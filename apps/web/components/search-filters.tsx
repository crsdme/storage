import { msg } from "../locales";
import {
  Bot,
  FileText,
  Hash,
  Images,
  Layers,
  Paperclip,
  RotateCcw,
  SquareCheckBig,
  User,
} from "lucide-react";
import type { Card, Language } from "../../../packages/contracts";
import { labelColors } from "../../../packages/contracts";
import {
  fileExtension,
  modifiedRange,
  type SearchFilters,
} from "../../../packages/contracts/search";
import { Choice, DateField } from "./inputs";
import { FilterPicker, type FilterPickerOption } from "./filter-picker";
import { colorName } from "./color-label";
import { colorPalette } from "../lib/labels";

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
  const m = msg(ru);
  const update = (key: keyof SearchFilters, value: string) =>
    change({ ...filters, [key]: value || undefined });
  const hasAny =
    Object.values(filters).some(Boolean) ||
    (filter !== undefined && filter !== 9);

  const typeOptions: FilterPickerOption[] = [
    { value: "9", label: m.all, icon: Layers },
    { value: "32", label: m.notes, icon: FileText },
    { value: "31", label: m.tasks, icon: SquareCheckBig },
    { value: "33", label: m.trashFilesSection, icon: Images },
  ];

  const statusOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllStatuses },
    { value: "open", label: m.viewsOpen, swatch: "#f59e0b" },
    { value: "done", label: m.viewsCompleted, swatch: "#22c55e" },
  ];

  const folderOptions: [string, string][] = [["", m.viewsAllLists], ...folders];
  if (filters.folder && !folders.some(([id]) => id === filters.folder)) {
    folderOptions.push([filters.folder, m.viewsDeletedList]);
  }

  const authorOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllCreators },
    ...authors.map(([id, text]) => ({
      value: id,
      label: text,
      icon: id === "You" ? User : Bot,
    })),
  ];
  if (filters.author && !authors.some(([id]) => id === filters.author)) {
    authorOptions.push({ value: filters.author, label: filters.author, icon: User });
  }

  const tagOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllTags },
    ...tags.map((tag) => ({ value: tag, label: "#" + tag, icon: Hash })),
  ];
  if (filters.tag && !tags.includes(filters.tag)) {
    tagOptions.push({ value: filters.tag, label: "#" + filters.tag, icon: Hash });
  }

  const colorOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllColors },
    ...labelColors.map((key) => ({
      value: key,
      label: colorName(key, ru),
      swatch: colorPalette[key][0],
    })),
  ];

  const commonExts = [
    "pdf",
    "png",
    "jpg",
    "jpeg",
    "webp",
    "gif",
    "svg",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "csv",
    "txt",
    "md",
    "zip",
    "mp4",
    "mp3",
    "json",
  ];
  const mergedExts = new Map<string, string>();
  for (const [id, text] of fileTypes) mergedExts.set(id.toLowerCase(), text);
  for (const ext of commonExts) {
    if (!mergedExts.has(ext)) mergedExts.set(ext, "." + ext);
  }
  const fileTypeOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllTypes },
    ...[...mergedExts.entries()].map(([id, text]) => ({
      value: id,
      label: text,
      icon: Paperclip,
    })),
  ];
  if (filters.fileType && !mergedExts.has(filters.fileType.toLowerCase())) {
    fileTypeOptions.push({
      value: filters.fileType,
      label: "." + filters.fileType,
      icon: Paperclip,
    });
  }

  const fieldCls =
    "flex items-center justify-between gap-2.5 text-[12.5px] text-fg-soft [&_.choice]:min-w-0 [&_.choice]:w-[176px] [&_.choice]:min-h-[30px] [&_.choice]:justify-between";
  const dateFieldCls =
    "block [&_.prop]:flex [&_.prop]:items-center [&_.prop]:justify-between [&_.prop]:gap-2.5 [&_.prop]:p-0 [&_.prop]:border-0 [&_.prop>span]:text-[12.5px] [&_.prop>span]:text-fg-soft [&_.prop>span]:gap-[5px] [&_.prop>span_svg]:w-[13px] [&_.prop>span_svg]:h-[13px] [&_.dateTrigger]:w-[176px] [&_.dateTrigger]:min-h-[30px] [&_.dateTrigger]:justify-between";

  return (
    <div
      id="search-filters"
      className="flex flex-col gap-2"
      role="region"
      aria-label={m.searchFilters}
    >
      <div className="flex items-center justify-between pb-1.5 border-b border-edge text-[13px] text-fg">
        <b>{m.viewsFilters}</b>
        {hasAny && (
          <button
            type="button"
            className="min-h-0 py-[3px] px-2 gap-[5px] text-xs text-fg-soft bg-transparent rounded-md hover:bg-hover hover:text-fg [&_svg]:w-3 [&_svg]:h-3"
            onClick={() => {
              change({});
              onFilterChange?.(9);
            }}
          >
            <RotateCcw />
            {m.viewsClear}
          </button>
        )}
      </div>

      {onFilterChange && filter !== undefined && (
        <div className={fieldCls}>
          <span>{m.type}</span>
          <FilterPicker
            label={m.type}
            value={String(filter)}
            options={typeOptions}
            onChange={(v) => onFilterChange(Number(v))}
            russian={ru}
            searchable={false}
          />
        </div>
      )}

      <div className={fieldCls}>
        <span>{m.viewsStatus}</span>
        <FilterPicker
          label={m.viewsStatus}
          value={filters.status ?? ""}
          options={statusOptions}
          onChange={(v) => update("status", v)}
          russian={ru}
          searchable={false}
        />
      </div>

      <div className={fieldCls}>
        <span>{m.fileViewList}</span>
        <Choice
          label={m.fileViewList}
          value={filters.folder ?? ""}
          options={folderOptions}
          change={(v) => update("folder", v)}
          folder
          align="end"
        />
      </div>

      <div className={fieldCls}>
        <span>{m.viewsCreatedBy}</span>
        <FilterPicker
          label={m.viewsCreatedBy}
          value={filters.author ?? ""}
          options={authorOptions}
          onChange={(v) => update("author", v)}
          russian={ru}
        />
      </div>

      <div className={fieldCls}>
        <span>{m.viewsTag}</span>
        <FilterPicker
          label={m.viewsTag}
          value={filters.tag ?? ""}
          options={tagOptions}
          onChange={(v) => update("tag", v)}
          russian={ru}
        />
      </div>

      <div className={fieldCls}>
        <span>{m.cardsLabelColor}</span>
        <FilterPicker
          label={m.cardsLabelColor}
          value={filters.color ?? ""}
          options={colorOptions}
          onChange={(v) => update("color", v)}
          russian={ru}
        />
      </div>

      <div className={fieldCls}>
        <span>{m.viewsAttachmentType}</span>
        <FilterPicker
          label={m.viewsAttachmentType}
          value={filters.fileType ?? ""}
          options={fileTypeOptions}
          onChange={(v) => update("fileType", v)}
          russian={ru}
          allowCustom
          customPlaceholder={m.viewsCustomExtPlaceholder}
          formatCustom={(raw) => {
            const cleaned = raw
              .trim()
              .replace(/^\.+/, "")
              .toLowerCase()
              .replace(/[^a-z0-9_-]/g, "");
            if (!cleaned) return null;
            return { value: cleaned, label: "." + cleaned };
          }}
        />
      </div>

      {(
        [
          ["from", m.viewsModifiedFrom],
          ["to", m.viewsModifiedThrough],
        ] as const
      ).map(([key, label]) => (
        <div className={dateFieldCls} key={key}>
          <DateField
            label={label}
            value={filters[key] ?? ""}
            change={(v) => update(key, v)}
            russian={ru}
          />
        </div>
      ))}

      {invalidRange && <small role="alert">{m.viewsTheStartDateMust}</small>}
    </div>
  );
}
