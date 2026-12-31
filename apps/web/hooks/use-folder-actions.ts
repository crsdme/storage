import { msg } from "../locales";
import type { ListViewDefinition, Snapshot } from "../../../packages/contracts";
import type { FolderTarget } from "../components/app-popup";
import { api, live, uid } from "../lib/api";
import type { Messages } from "../locales";
import type { RemoteSnapshot } from "./use-library-sync";

export function useFolderActions(ctx: {
  db: Snapshot;
  ru: boolean;
  m: Messages;
  busy: boolean;
  writing: boolean;
  originalNotes: string;
  folderDeletion: FolderTarget | null;
  folderIndex: Map<string, Snapshot["folders"][number]>;
  favorites: string[];
  pathTo: (key?: string) => string[];
  pathLabel: (key: string) => string;
  reveal: (key?: string) => void;
  go: (key: string, pos?: number) => void;
  applyRemote: (data: RemoteSnapshot) => void;
  change: (op: string, arg?: object) => Promise<boolean>;
  save: (next: Snapshot, waitForCommit?: boolean) => Promise<boolean>;
  setBusy: (b: boolean) => void;
  setError: (msg: string) => void;
  setFolderDeletion: (target: FolderTarget | null) => void;
}) {
  const { db, ru, m } = ctx;
  const { folders, items, events } = db;

  function toggleFavorite(key: string) {
    const row = ctx.folderIndex.get(key);
    if (!row || ctx.writing || ctx.busy) return;
    const favorite = !ctx.favorites.includes(key);
    if (live) {
      void ctx.change("updateFolder", {
        row: [key, row[1], row[2] ?? null],
        before: row.slice(1),
        favorite,
      });
    } else {
      void ctx.save(
        {
          ...db,
          favoriteFolders: favorite
            ? [...ctx.favorites, key]
            : ctx.favorites.filter((id) => id !== key),
        },
        true,
      );
    }
  }

  async function saveFolder(
    previous: Snapshot["folders"][number] | null,
    title: string,
    parent?: string,
    notes?: string,
    presetViews?: ListViewDefinition[],
  ) {
    if (previous && ctx.pathTo(parent).includes(previous[0])) return false;
    if (
      folders.some(
        (f) =>
          f[1].toLowerCase() === title.toLowerCase() &&
          (f[2] || "") === (parent || "") &&
          f[0] !== previous?.[0],
      )
    )
      return ctx.setError(m.folderExists);
    const k = previous?.[0] ?? uid();
    if (live) {
      if (
        !(await ctx.change(previous ? "updateFolder" : "folder", {
          before: previous?.slice(1),
          beforeNotes: notes === undefined ? undefined : ctx.originalNotes,
          notes,
          row: [k, title, parent || null],
        }))
      )
        return;
      if (!previous && presetViews !== undefined) {
        await ctx.change("saveListViews", { folder: k, views: presetViews });
      }
    } else
      ctx.save({
        ...db,
        folderNotes:
          notes === undefined
            ? db.folderNotes
            : { ...db.folderNotes, [k]: notes },
        listViews:
          !previous && presetViews !== undefined
            ? { ...(db.listViews ?? {}), [k]: presetViews }
            : db.listViews,
        folders: [
          ...folders.filter((f) => f[0] !== k),
          [k, title, parent || undefined],
        ],
      });
    ctx.reveal(parent);
    ctx.go(k);
    return k;
  }

  const deletedFolder = ctx.folderDeletion?.row[0];
  const folderDeletionIssue = !ctx.folderDeletion
    ? ""
    : ctx.pathLabel(ctx.folderDeletion.row[0]) !== ctx.folderDeletion.path ||
        ctx.folderIndex.get(ctx.folderDeletion.row[0])?.[2] !==
          ctx.folderDeletion.row[2]
      ? msg(ru).sidebarFolderChangedRefreshThe
      : folders.some((f) => f[2] === deletedFolder) ||
          items.some((item) => item.folder.toLowerCase() === deletedFolder)
        ? msg(ru).sidebarMoveCardsAndSubfolders
        : db.folderNotes?.[ctx.folderDeletion.row[0]]
          ? msg(ru).sidebarClearFolderNotesFirst
          : "";

  async function deleteFolder() {
    if (!ctx.folderDeletion || folderDeletionIssue || ctx.busy) return;
    const [key, name, parent] = ctx.folderDeletion.row;
    ctx.setBusy(true);
    try {
      if (live) {
        if (
          !(await ctx.change("deleteFolder", {
            row: [key, name, parent ?? null],
          }))
        ) {
          try {
            ctx.applyRemote(await api("sync", { rev: db.rev, delta: true }));
          } catch {}
        }
      } else {
        ctx.save({
          ...db,
          folders: folders.filter((f) => f[0] !== key),
          favoriteFolders: ctx.favorites.filter((id) => id !== key),
          events: [
            {
              id: key,
              name,
              author: "You",
              time: Date.now(),
              action: 51,
              folderEvent: true,
            },
            ...events,
          ],
          undo: null,
        });
      }
    } finally {
      ctx.setBusy(false);
      ctx.setFolderDeletion(null);
    }
  }

  return { toggleFavorite, saveFolder, deleteFolder, folderDeletionIssue };
}
