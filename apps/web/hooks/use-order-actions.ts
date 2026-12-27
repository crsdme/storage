import type { Card, Folder, Snapshot } from "../../../packages/contracts";
import { live } from "../lib/api";
import {
  mergeGroupOrder,
  reorderList,
  sortFoldersByOrder,
  type DropPosition,
} from "../lib/order";

export function useOrderActions({
  db,
  change,
  save,
  moveFolder,
}: {
  db: Snapshot;
  change: (op: string, arg?: object) => Promise<boolean>;
  save: (next: Snapshot) => void;
  moveFolder: (row: Folder, parent?: string) => unknown;
}) {
  async function reorderFolder(
    row: Folder,
    targetKey: string,
    position: DropPosition,
  ) {
    const target = db.folders.find((f) => f[0] === targetKey);
    if (!target || row[0] === targetKey) return;
    if ((row[2] ?? undefined) !== (target[2] ?? undefined)) {
      await moveFolder(row, target[2]);
    }
    const ordered = sortFoldersByOrder(db.folders, db.folderOrder).map(
      (f) => f[0],
    );
    const next = reorderList(ordered, row[0], targetKey, position);
    if (live) {
      await change("folderOrder", { order: next });
      return;
    }
    save({ ...db, folderOrder: next });
  }

  async function reorderCard(
    view: string,
    sourceId: Card["id"],
    targetId: Card["id"],
    position: DropPosition,
    groupIds: (string | number)[],
  ) {
    const ids = groupIds.map(String);
    const nextGroup = reorderList(
      ids,
      String(sourceId),
      String(targetId),
      position,
    );
    const next = mergeGroupOrder(db.cardOrder?.[view], ids, nextGroup);
    if (live) {
      await change("cardOrder", { view, order: next });
      return;
    }
    save({ ...db, cardOrder: { ...db.cardOrder, [view]: next } });
  }

  return { reorderFolder, reorderCard };
}
