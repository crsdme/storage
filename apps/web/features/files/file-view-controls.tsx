import { ArrowDown, ArrowUp, LayoutGrid, List } from "lucide-react";
import type { FileLayout } from "../../../../packages/contracts";
import { getIntlLocale, msg, getMessages } from "../../locales";
import type { FileEntry } from "./file-folder-tiles";

export type FileViewMode = "grid" | "list";
export type FileSortField = "name" | "size";
export type FileSortDir = "asc" | "desc";
export type FileViewPrefs = {
  mode: FileViewMode;
  sort: FileSortField;
  dir: FileSortDir;
};

const STORAGE_KEY = "storageFileView";
const DEFAULT_PREFS: FileViewPrefs = {
  mode: "grid",
  sort: "name",
  dir: "asc",
};

export function loadFileViewPrefs(): FileViewPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<FileViewPrefs> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_PREFS;
    return {
      mode: parsed.mode === "list" ? "list" : "grid",
      sort: parsed.sort === "size" ? "size" : "name",
      dir: parsed.dir === "desc" ? "desc" : "asc",
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveFileViewPrefs(prefs: FileViewPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function hasKnownSize(size: number | undefined): size is number {
  return typeof size === "number" && Number.isFinite(size) && size >= 0;
}

export function formatFileSize(size: number | undefined, ru: boolean): string {
  if (!hasKnownSize(size)) return getMessages(ru).fileSizeUnknown;
  if (size < 1024) return `${size} ${msg(ru).filesB}`;
  if (size < 1048576)
    return `${Math.max(1, Math.round(size / 1024))} ${msg(ru).filesKb}`;
  if (size < 1073741824)
    return `${(size / 1048576).toFixed(1)} ${msg(ru).filesMb}`;
  return `${(size / 1073741824).toFixed(1)} ${msg(ru).filesGb}`;
}

export function sortFileFolders(
  folders: readonly FileLayout["folders"][number][],
  sort: FileSortField,
  dir: FileSortDir,
  ru: boolean,
): FileLayout["folders"][number][] {
  const locale = getIntlLocale(ru);
  const sign = sort === "name" && dir === "desc" ? -1 : 1;
  return [...folders].sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, locale, {
      numeric: true,
      sensitivity: "base",
    });
    if (cmp !== 0) return cmp * sign;
    return a.id.localeCompare(b.id);
  });
}

export function sortFileEntries(
  entries: readonly FileEntry[],
  sort: FileSortField,
  dir: FileSortDir,
  ru: boolean,
): FileEntry[] {
  const locale = getIntlLocale(ru);
  const sign = dir === "desc" ? -1 : 1;
  const compareNames = (a: FileEntry, b: FileEntry) => {
    const byFile = a.file.name.localeCompare(b.file.name, locale, {
      numeric: true,
      sensitivity: "base",
    });
    if (byFile !== 0) return byFile;
    const byCard = a.card.name.localeCompare(b.card.name, locale, {
      numeric: true,
      sensitivity: "base",
    });
    if (byCard !== 0) return byCard;
    const byId = String(a.card.id).localeCompare(String(b.card.id));
    if (byId !== 0) return byId;
    return a.index - b.index;
  };
  return [...entries].sort((a, b) => {
    if (sort === "size") {
      const aSize = a.file.size;
      const bSize = b.file.size;
      const aKnown = hasKnownSize(aSize);
      const bKnown = hasKnownSize(bSize);
      if (aKnown && !bKnown) return -1;
      if (!aKnown && bKnown) return 1;
      if (aKnown && bKnown && aSize !== bSize) {
        return (aSize - bSize) * sign;
      }
      return compareNames(a, b);
    }
    const byFile = a.file.name.localeCompare(b.file.name, locale, {
      numeric: true,
      sensitivity: "base",
    });
    if (byFile !== 0) return byFile * sign;
    return compareNames(a, b);
  });
}

export function FileViewControls({
  prefs,
  ru,
  disabled,
  onChange,
}: {
  prefs: FileViewPrefs;
  ru: boolean;
  disabled: boolean;
  onChange: (next: FileViewPrefs) => void;
}) {
  const m = getMessages(ru);
  const dirLabel = prefs.dir === "asc" ? m.fileSortAsc : m.fileSortDesc;
  const DirIcon = prefs.dir === "asc" ? ArrowUp : ArrowDown;

  function toggleSort(field: FileSortField) {
    if (prefs.sort === field) {
      onChange({ ...prefs, dir: prefs.dir === "asc" ? "desc" : "asc" });
    } else {
      onChange({ ...prefs, sort: field, dir: "asc" });
    }
  }

  const segBtn =
    "min-h-7 px-2 py-1 rounded-[7px] border-0 bg-transparent text-muted text-[12px] gap-[5px] hover:text-fg hover:bg-hover aria-pressed:text-fg aria-pressed:bg-active";

  return (
    <div className="fileViewControls flex items-center gap-1.5 flex-wrap min-w-0">
      <div className="fileSegment inline-flex items-center gap-0.5 p-0.5 rounded-[9px] border border-edge bg-surface" role="group" aria-label={m.fileSortBy}>
        <button
          type="button"
          className={segBtn}
          disabled={disabled}
          aria-pressed={prefs.sort === "name"}
          aria-label={
            prefs.sort === "name"
              ? `${m.fileSortName} (${dirLabel})`
              : m.fileSortName
          }
          title={
            prefs.sort === "name"
              ? `${m.fileSortName} (${dirLabel})`
              : m.fileSortName
          }
          onClick={() => toggleSort("name")}
        >
          <span>{m.fileSortName}</span>
          {prefs.sort === "name" && <DirIcon size={13} />}
        </button>
        <button
          type="button"
          className={segBtn}
          disabled={disabled}
          aria-pressed={prefs.sort === "size"}
          aria-label={
            prefs.sort === "size"
              ? `${m.fileSortSize} (${dirLabel})`
              : m.fileSortSize
          }
          title={
            prefs.sort === "size"
              ? `${m.fileSortSize} (${dirLabel})`
              : m.fileSortSize
          }
          onClick={() => toggleSort("size")}
        >
          <span>{m.fileSortSize}</span>
          {prefs.sort === "size" && <DirIcon size={13} />}
        </button>
      </div>
      <div className="fileSegment inline-flex items-center gap-0.5 p-0.5 rounded-[9px] border border-edge bg-surface" role="group" aria-label={m.fileViewMode}>
        <button
          type="button"
          className={segBtn}
          disabled={disabled}
          aria-pressed={prefs.mode === "grid"}
          aria-label={m.fileViewGrid}
          title={m.fileViewGrid}
          onClick={() => onChange({ ...prefs, mode: "grid" })}
        >
          <LayoutGrid size={14} />
        </button>
        <button
          type="button"
          className={segBtn}
          disabled={disabled}
          aria-pressed={prefs.mode === "list"}
          aria-label={m.fileViewList}
          title={m.fileViewList}
          onClick={() => onChange({ ...prefs, mode: "list" })}
        >
          <List size={14} />
        </button>
      </div>
    </div>
  );
}
