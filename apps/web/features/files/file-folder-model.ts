import type { Attachment, Card, FileLayout } from "../../../../packages/contracts";
import { getDefaultFileFolder } from "../../lib/ui-state";
import { canPreview } from "./attachment-gallery";
import type { FileEntry } from "./file-folder-tiles";
import {
  loadFileViewPrefs,
  sortFileEntries,
  sortFileFolders,
  type FileViewPrefs,
} from "./file-view-controls";

export function buildFolderState(
  cards: Card[],
  layout: FileLayout,
  current: string,
  prefs: FileViewPrefs,
  ru: boolean,
) {
  const { folders } = layout;
  const byId = new Map(folders.map((f) => [f.id, f]));
  const active = byId.get(current);
  const children = folders.filter((f) => (f.parent ?? "") === current);
  function path(id: string) {
    const result: typeof folders = [];
    for (let f = byId.get(id); f; f = byId.get(f.parent ?? "")) result.push(f);
    return result.reverse();
  }
  const hasChildrenOf = (id: string) =>
    folders.some((f) => (f.parent ?? "") === id);
  const root = ru ? "Мои файлы" : "My files";
  const options: [string, string][] = [];
  const counts = new Map(children.map((f) => [f.id, 0]));
  const branch = new Map<string, string>();
  for (const folder of folders) {
    const route = path(folder.id);
    options.push([folder.id, route.map((f) => f.name).join(" / ")]);
    const child = route.find((f) => (f.parent ?? "") === current);
    if (child) branch.set(folder.id, child.id);
  }
  options.sort((a, b) => a[1].localeCompare(b[1]));
  options.unshift(["", root]);
  const savedDefault = getDefaultFileFolder();
  const defaultKey = savedDefault && byId.has(savedDefault) ? savedDefault : "";
  const entries = cards
    .flatMap((card) => card.files.map((file, index) => ({ card, file, index })))
    .filter(({ file }) => {
      const key =
        file.container && byId.has(file.container) ? file.container : defaultKey;
      const child = branch.get(key);
      if (child) counts.set(child, counts.get(child)! + 1);
      return key === current;
    });
  return {
    byId,
    active,
    path,
    hasChildrenOf,
    root,
    options,
    counts,
    sortedChildren: sortFileFolders(children, prefs.sort, prefs.dir, ru),
    sortedEntries: sortFileEntries(entries, prefs.sort, prefs.dir, ru),
  };
}

export function resolveFolderGallery(
  cards: Card[],
  layout: FileLayout,
  current: string,
  cardId: Card["id"],
  fileIndex: number,
  ru: boolean,
  token?: string,
): { images: Attachment[]; start: number } | undefined {
  const valid = new Set(layout.folders.map((f) => f.id));
  const savedDefault = getDefaultFileFolder();
  const defaultKey = savedDefault && valid.has(savedDefault) ? savedDefault : "";
  const prefs = loadFileViewPrefs();
  const entries: FileEntry[] = sortFileEntries(
    cards
      .flatMap((card) =>
        card.files.map((file, index) => ({ card, file, index })),
      )
      .filter(({ file }) => {
        const key =
          file.container && valid.has(file.container) ? file.container : defaultKey;
        return key === current && canPreview(file, token);
      }),
    prefs.sort,
    prefs.dir,
    ru,
  );
  const start = entries.findIndex(
    (entry) => entry.card.id === cardId && entry.index === fileIndex,
  );
  if (start === -1) return undefined;
  return { images: entries.map((entry) => entry.file), start };
}

export function validateFolderDraft(
  layout: FileLayout,
  draft: { id: string; name: string; version: number; parent?: string },
  ru: boolean,
): { error?: string; next?: FileLayout; id?: string } {
  const name = draft.name.trim();
  if (!name) return {};
  if (
    layout.folders.some(
      (f) =>
        f.id !== draft.id &&
        f.parent === draft.parent &&
        f.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    return {
      error: ru
        ? "Выберите другое название папки."
        : "Choose another folder name.",
    };
  }
  if (layout.version !== draft.version) {
    return {
      error: ru
        ? "Список изменился. Откройте редактор заново."
        : "Folder list changed. Reopen the editor.",
    };
  }
  const id = draft.id || crypto.randomUUID();
  const folder = { id, name, parent: draft.parent };
  return {
    id,
    next: {
      version: layout.version,
      folders: draft.id
        ? layout.folders.map((f) => (f.id === id ? folder : f))
        : [...layout.folders, folder],
    },
  };
}
