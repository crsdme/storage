import { useRef, useState, type DragEvent } from "react";
import type { Card, Folder } from "../../../packages/contracts";
import type { DropPosition } from "../lib/order";

type Source =
  | { kind: "card"; card: Card; groupKey?: string | number }
  | { kind: "folder"; row: Folder };
type Hover =
  | { kind: "folder"; key: string | null; pos: "active" | DropPosition }
  | { kind: "card"; id: Card["id"]; pos: DropPosition }
  | { kind: "day"; day: string }
  | null;
type Options = {
  disabled: boolean;
  today?: string;
  pathTo: (key: string) => string[];
  moveCard: (item: Card, key: string) => void;
  setCardDue?: (item: Card, due: string) => void;
  markCardStar?: (item: Card) => void;
  moveFolder: (row: Folder, parent?: string) => void;
  reorderFolder?: (row: Folder, targetKey: string, pos: DropPosition) => void;
  reorderCard?: (
    view: string,
    sourceId: Card["id"],
    targetId: Card["id"],
    pos: DropPosition,
    groupIds: (string | number)[],
  ) => void;
  importFiles?: (files: FileList, target: string) => void;
};

// Only a drag started inside this window may move an existing record.
export function useLibraryDrag(options: Options) {
  const source = useRef<Source | null>(null);
  const [hover, setHover] = useState<Hover>(null);
  function clear() {
    source.current = null;
    setHover(null);
  }
  function folderDropPos(
    key: string | null,
    event: DragEvent,
  ): "active" | DropPosition | null {
    if (options.disabled) return null;
    const value = source.current;
    if (!value)
      return key &&
        options.importFiles &&
        event.dataTransfer.types.includes("Files")
        ? "active"
        : null;
    if (value.kind === "card") {
      if (key === "today") return options.setCardDue ? "active" : null;
      if (key === "stars") return options.markCardStar && !value.card.star ? "active" : null;
      return key && key !== value.card.folder ? "active" : null;
    }
    if (key === "inbox" || key === "today" || key === "stars") return null;
    if (!key) return value.row[2] ? "active" : null;
    if (value.row[0] === key || options.pathTo(key).includes(value.row[0]))
      return null;
    const canNest = (value.row[2] ?? null) !== key;
    if (!options.reorderFolder) return canNest ? "active" : null;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - rect.top) / Math.max(rect.height, 1);
    if (ratio < 0.28) return "before";
    if (ratio > 0.72) return "after";
    return canNest ? "active" : ratio < 0.5 ? "before" : "after";
  }
  function cardDropPos(
    target: Card,
    groupKey: string | number,
    event: DragEvent,
  ): DropPosition | null {
    if (options.disabled || !options.reorderCard) return null;
    const value = source.current;
    if (
      !value ||
      value.kind !== "card" ||
      value.card.id === target.id ||
      value.groupKey !== groupKey
    )
      return null;
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientY - rect.top < rect.height / 2 ? "before" : "after";
  }
  return {
    source: (value: Source) => ({
      draggable: !options.disabled,
      onDragStart: (event: DragEvent) => {
        source.current = value;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-storage-entry", value.kind);
        event.dataTransfer.setData(
          "application/x-storage-sidebar-item",
          JSON.stringify(
            value.kind === "folder"
              ? { kind: "folder", id: value.row[0] }
              : { kind: "card", id: String(value.card.id) },
          ),
        );
      },
      onDragEnd: clear,
    }),
    target: (key: string | null) => ({
      "data-drop":
        hover?.kind === "folder" && hover.key === key ? hover.pos : undefined,
      onDragOver: (event: DragEvent) => {
        const pos = folderDropPos(key, event);
        if (!pos) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = source.current ? "move" : "copy";
        setHover((prev) =>
          prev?.kind === "folder" && prev.key === key && prev.pos === pos
            ? prev
            : { kind: "folder", key, pos },
        );
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setHover((prev) =>
            prev?.kind === "folder" && prev.key === key ? null : prev,
          );
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        const value = source.current;
        const pos = folderDropPos(key, event);
        clear();
        if (!pos) return;
        if (value?.kind === "folder") {
          if (pos === "active") options.moveFolder(value.row, key ?? undefined);
          else if (key) options.reorderFolder?.(value.row, key, pos);
        } else if (key === "today" && value?.kind === "card") {
          if (options.today) options.setCardDue?.(value.card, options.today);
        } else if (key === "stars" && value?.kind === "card") {
          options.markCardStar?.(value.card);
        } else if (key && value) options.moveCard(value.card, key);
        else if (key) options.importFiles?.(event.dataTransfer.files, key);
      },
    }),
    cardTarget: (
      target: Card,
      view: string,
      groupKey: string | number,
      groupIds: (string | number)[],
    ) => ({
      "data-drop":
        hover?.kind === "card" && hover.id === target.id
          ? hover.pos
          : undefined,
      onDragOver: (event: DragEvent) => {
        const pos = cardDropPos(target, groupKey, event);
        if (!pos) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setHover((prev) =>
          prev?.kind === "card" && prev.id === target.id && prev.pos === pos
            ? prev
            : { kind: "card", id: target.id, pos },
        );
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setHover((prev) =>
            prev?.kind === "card" && prev.id === target.id ? null : prev,
          );
      },
      onDrop: (event: DragEvent) => {
        const value = source.current;
        const pos = cardDropPos(target, groupKey, event);
        if (!pos || value?.kind !== "card") return;
        event.preventDefault();
        event.stopPropagation();
        clear();
        options.reorderCard?.(view, value.card.id, target.id, pos, groupIds);
      },
    }),
    dayTarget: (dayKey: string) => ({
      "data-drop":
        hover?.kind === "day" && hover.day === dayKey ? "active" : undefined,
      onDragOver: (event: DragEvent) => {
        if (options.disabled || !options.setCardDue) return;
        const value = source.current;
        if (!value || value.kind !== "card") return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setHover((prev) =>
          prev?.kind === "day" && prev.day === dayKey
            ? prev
            : { kind: "day", day: dayKey },
        );
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setHover((prev) =>
            prev?.kind === "day" && prev.day === dayKey ? null : prev,
          );
      },
      onDrop: (event: DragEvent) => {
        const value = source.current;
        clear();
        if (options.disabled || !value || value.kind !== "card") return;
        event.preventDefault();
        options.setCardDue?.(value.card, dayKey);
      },
    }),
  };
}
