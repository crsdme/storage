import { useRef, useState, type DragEvent } from "react";
import type { Card, Folder } from "../../../packages/contracts";

type Source = { kind: "card"; card: Card } | { kind: "folder"; row: Folder };
type Options = {
  disabled: boolean;
  pathTo: (key: string) => string[];
  moveCard: (item: Card, key: string) => void;
  moveFolder: (row: Folder, parent?: string) => void;
  importFiles?: (files: FileList, target: string) => void;
};

// Only a drag started inside this window may move an existing record.
export function useLibraryDrag(options: Options) {
  const source = useRef<Source | null>(null);
  const [hover, setHover] = useState<string | null | undefined>();
  function clear() {
    source.current = null;
    setHover(undefined);
  }
  function allowed(key: string | null, event: DragEvent) {
    if (options.disabled) return false;
    const value = source.current;
    if (!value)
      return (
        !!key &&
        !!options.importFiles &&
        event.dataTransfer.types.includes("Files")
      );
    if (value.kind === "card") return !!key && key !== value.card.folder;
    return (
      key !== "inbox" &&
      (value.row[2] ?? null) !== key &&
      (!key || !options.pathTo(key).includes(value.row[0]))
    );
  }
  return {
    source: (value: Source) => ({
      draggable: !options.disabled,
      onDragStart: (event: DragEvent) => {
        source.current = value;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-storage-entry", value.kind);
      },
      onDragEnd: clear,
    }),
    target: (key: string | null) => ({
      "data-drop": hover === key ? "active" : undefined,
      onDragOver: (event: DragEvent) => {
        if (!allowed(key, event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = source.current ? "move" : "copy";
        setHover(key);
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setHover(undefined);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        const value = source.current,
          valid = allowed(key, event);
        clear();
        if (!valid) return;
        if (value?.kind === "folder")
          options.moveFolder(value.row, key ?? undefined);
        else if (key && value) options.moveCard(value.card, key);
        else if (key) options.importFiles?.(event.dataTransfer.files, key);
      },
    }),
  };
}
