import type { Folder } from "../../../packages/contracts";

export type DropPosition = "before" | "after";

export function sortFoldersByOrder(
  folders: Folder[],
  order?: string[],
): Folder[] {
  if (!order?.length) return folders;
  const rank = new Map(order.map((id, i) => [id, i]));
  return folders
    .map((folder, index) => ({ folder, index }))
    .sort((a, b) => {
      const ra = rank.get(a.folder[0]);
      const rb = rank.get(b.folder[0]);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return a.index - b.index;
    })
    .map((entry) => entry.folder);
}

export function reorderList(
  ids: string[],
  sourceId: string,
  targetId: string,
  position: DropPosition,
): string[] {
  const without = ids.filter((id) => id !== sourceId);
  const targetIndex = without.indexOf(targetId);
  if (targetIndex < 0) return ids;
  const insertAt = position === "before" ? targetIndex : targetIndex + 1;
  without.splice(insertAt, 0, sourceId);
  return without;
}

export function mergeGroupOrder(
  existing: string[] | undefined,
  groupIds: string[],
  nextGroupIds: string[],
): string[] {
  const inGroup = new Set(groupIds);
  const rest = (existing ?? []).filter((id) => !inGroup.has(id));
  return [...nextGroupIds, ...rest];
}

export function compareCardOrder(
  orderMap: Map<string, number> | null,
  aId: string | number,
  bId: string | number,
): number {
  if (!orderMap) return 0;
  const ra = orderMap.get(String(aId));
  const rb = orderMap.get(String(bId));
  if (ra !== undefined && rb !== undefined) return ra - rb;
  if (ra === undefined && rb !== undefined) return -1;
  if (ra !== undefined && rb === undefined) return 1;
  return 0;
}
