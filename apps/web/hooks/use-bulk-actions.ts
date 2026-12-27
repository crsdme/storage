import type {
  Card,
  FileTrashEntry,
  Snapshot,
} from "../../../packages/contracts";
import type { Confirmation } from "../components/confirm-dialog";
import type { useCardSelection } from "../features/cards/card-selection";
import { api, live } from "../lib/api";
import type { RemoteSnapshot } from "./use-library-sync";

export function useBulkActions(ctx: {
  db: Snapshot;
  ru: boolean;
  t: Record<number, string>;
  busy: boolean;
  selection: ReturnType<typeof useCardSelection>;
  validDestination: (key: string) => boolean;
  reveal: (key?: string) => void;
  go: (key: string, pos?: number) => void;
  applyRemote: (data: RemoteSnapshot) => void;
  change: (op: string, arg?: object) => Promise<boolean>;
  save: (next: Snapshot, waitForCommit?: boolean) => Promise<boolean>;
  setBusy: (b: boolean) => void;
  setError: (msg: string) => void;
  setSelectedId: (id: Card["id"] | null) => void;
  ask: (req: Confirmation) => void;
}) {
  const { db, ru, t } = ctx;
  const { items, events } = db;

  function askRemove(single?: Card) {
    const picked = single
      ? [{ card: single, rev: db.rev ?? 0 }]
      : [...ctx.selection.picked.values()];
    if (!picked.length || ctx.busy) return;
    const count = picked.length;
    const title =
      count === 1
        ? ru
          ? `Удалить «${picked[0].card.name}»?`
          : `Delete “${picked[0].card.name}”?`
        : ru
          ? `Удалить выбранные карточки (${count})?`
          : `Delete selected cards (${count})?`;
    ctx.ask({
      title,
      trash: true,
      message: ru
        ? "Карточки и вложения можно восстановить из корзины."
        : "You can restore cards and attachments from Trash.",
      action: ru ? "В корзину" : "Move to Trash",
      accept: async () => {
        if (live) {
          const cards = picked.map(({ card, rev }) => ({ id: card.id, rev }));
          ctx.applyRemote(
            await api(
              count === 1 ? "remove" : "removeCards",
              count === 1
                ? { item: { id: cards[0].id }, rev: cards[0].rev, delta: true }
                : { cards, rev: db.rev, delta: true },
            ),
          );
        } else {
          if (picked.some(({ card }) => !items.includes(card)))
            throw Error(
              ru
                ? "Карточки изменились. Выделите их заново."
                : "Cards changed. Select them again.",
            );
          const ids = new Set(picked.map(({ card }) => card.id));
          const time = Date.now();
          const ok = await ctx.save(
            {
              ...db,
              items: items.filter((card) => !ids.has(card.id)),
              trash: [
                ...picked.map(({ card }) => ({ card, time })),
                ...(db.trash ?? []),
              ],
              events: [
                ...picked.map(({ card }) => ({
                  id: card.id,
                  name: card.name,
                  folder: card.folder,
                  author: "You",
                  time,
                  action: 51,
                })),
                ...events,
              ],
              undo:
                count === 1
                  ? { id: picked[0].card.id, old: picked[0].card }
                  : null,
            },
            true,
          );
          if (!ok) throw Error(t[57]);
        }
        ctx.selection.clear();
        ctx.setSelectedId(null);
      },
    });
  }

  async function moveSelected(key: string) {
    if (ctx.busy || !ctx.selection.picked.size) return;
    const picked = [...ctx.selection.picked.values()];
    ctx.setBusy(true);
    try {
      if (live) {
        if (
          !(await ctx.change("moveCards", {
            folder: key,
            cards: picked.map(({ card, rev }) => ({ id: card.id, rev })),
          }))
        )
          return;
      } else {
        if (
          !ctx.validDestination(key) ||
          picked.some(({ card }) => !items.includes(card))
        ) {
          ctx.setError(
            ru
              ? "Выбранные карточки или папка изменились. Выделите карточки заново."
              : "The selected cards or folder changed. Select the cards again.",
          );
          return;
        }
        const time = Date.now();
        const changed = new Set(
          picked
            .filter(({ card }) => card.folder !== key)
            .map(({ card }) => card.id),
        );
        const saved = await ctx.save(
          {
            ...db,
            items: items.map((item) =>
              changed.has(item.id) ? { ...item, folder: key, time } : item,
            ),
            events: [
              ...picked
                .filter(({ card }) => changed.has(card.id))
                .map(({ card }) => ({
                  id: card.id,
                  name: card.name,
                  author: "You",
                  time,
                  folder: key,
                  action: 49,
                  batchMove: true,
                })),
              ...events,
            ],
            undo: null,
          },
          true,
        );
        if (!saved) return;
      }
      ctx.setError("");
      ctx.reveal(key);
      ctx.go(key);
    } finally {
      ctx.setBusy(false);
    }
  }

  async function moveFiles(
    entries: { card: Card; index: number }[],
    container: string,
  ): Promise<boolean> {
    if (ctx.busy || !entries.length) return false;
    const layout = db.fileLayout ?? { version: 0, folders: [] };
    ctx.setBusy(true);
    try {
      if (live) {
        const ok = await ctx.change("moveFiles", {
          container,
          fileLayoutVersion: layout.version,
          files: entries.map(({ card, index }) => ({
            cardId: card.id,
            index,
            rev: db.rev ?? 0,
          })),
        });
        if (ok) ctx.setError("");
        return ok;
      }
      const validFolders = new Set(layout.folders.map((folder) => folder.id));
      if (
        (container && !validFolders.has(container)) ||
        entries.some(
          ({ card, index }) =>
            !items.includes(card) || index < 0 || index >= card.files.length,
        )
      ) {
        ctx.setError(
          ru
            ? "Выбранные вложения или папка изменились. Обновите список и повторите перенос."
            : "Selected files or folder changed. Refresh and try again.",
        );
        return false;
      }
      const byCard = new Map<Card["id"], Set<number>>();
      for (const { card, index } of entries) {
        const set = byCard.get(card.id) ?? new Set<number>();
        set.add(index);
        byCard.set(card.id, set);
      }
      const time = Date.now();
      const target = container || undefined;
      const movedCards: Card[] = [];
      const nextItems = items.map((item) => {
        const indices = byCard.get(item.id);
        if (!indices) return item;
        let changed = false;
        const nextFiles = item.files.map((file, idx) => {
          if (!indices.has(idx) || file.container === target) return file;
          changed = true;
          const updated = { ...file };
          if (target) updated.container = target;
          else delete updated.container;
          return updated;
        });
        if (!changed) return item;
        movedCards.push(item);
        return { ...item, files: nextFiles, time };
      });
      if (!movedCards.length) return true;
      const saved = await ctx.save(
        {
          ...db,
          items: nextItems,
          events: [
            ...movedCards.map((card) => ({
              id: card.id,
              name: card.name,
              author: "You",
              time,
              folder: card.folder,
              action: 49,
              batchFileMove: true,
            })),
            ...events,
          ],
          undo: null,
        },
        true,
      );
      if (saved) ctx.setError("");
      return saved;
    } finally {
      ctx.setBusy(false);
    }
  }

  async function trashFiles(
    entries: { card: Card; index: number }[],
  ): Promise<boolean> {
    if (ctx.busy || !entries.length) return false;
    ctx.setBusy(true);
    try {
      if (live) {
        const ok = await ctx.change("trashFiles", {
          files: entries.map(({ card, index }) => ({
            cardId: card.id,
            index,
            rev: db.rev ?? 0,
          })),
        });
        if (ok) ctx.setError("");
        return ok;
      }
      const byCard = new Map<Card["id"], Set<number>>();
      for (const { card, index } of entries) {
        const set = byCard.get(card.id) ?? new Set<number>();
        set.add(index);
        byCard.set(card.id, set);
      }
      const time = Date.now();
      const trashed: NonNullable<Snapshot["fileTrash"]> = [];
      const nextItems = items.map((item) => {
        const indices = byCard.get(item.id);
        if (!indices) return item;
        const nextFiles = item.files.filter((file, idx) => {
          if (!indices.has(idx)) return true;
          trashed.push({ cardId: item.id, cardName: item.name, file, time });
          return false;
        });
        return { ...item, files: nextFiles, time };
      });
      const saved = await ctx.save(
        {
          ...db,
          items: nextItems,
          fileTrash: [...trashed, ...(db.fileTrash ?? [])],
          undo: null,
        },
        true,
      );
      if (saved) ctx.setError("");
      return saved;
    } finally {
      ctx.setBusy(false);
    }
  }

  async function restoreFile(entry: FileTrashEntry) {
    if (live) {
      const ok = await ctx.change("restoreFile", {
        seq: entry.seq,
        fileIndex: entry.fileIndex,
      });
      if (!ok)
        throw Error(
          ru ? "Не удалось восстановить файл." : "Could not restore file.",
        );
      return;
    }
    const list = db.fileTrash ?? [];
    const target = list[entry.fileIndex];
    if (!target) return;
    if (!items.some((c) => c.id === target.cardId))
      throw Error(
        ru
          ? "Карточка удалена. Сначала восстановите карточку."
          : "Card was deleted. Restore the card first.",
      );
    const saved = await ctx.save(
      {
        ...db,
        items: items.map((c) =>
          c.id === target.cardId
            ? { ...c, files: [...c.files, target.file], time: Date.now() }
            : c,
        ),
        fileTrash: list.filter((_, i) => i !== entry.fileIndex),
      },
      true,
    );
    if (!saved) throw Error(ru ? "Не удалось сохранить." : "Could not save.");
  }

  return { askRemove, moveSelected, moveFiles, trashFiles, restoreFile };
}
