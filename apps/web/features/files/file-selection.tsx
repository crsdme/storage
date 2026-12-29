import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Folder } from "lucide-react";
import { Actions } from "../../components/commands";
import type { Confirmation } from "../../components/confirm-dialog";
import { getMessages } from "../../locales";
import type { FileEntry } from "./file-folder-tiles";

export function fileEntryKey(entry: FileEntry): string {
  return `${entry.card.id}:${entry.index}`;
}

export function isSpaceKey(e: {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
}): boolean {
  return (
    (e.key === " " || e.code === "Space") &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !e.shiftKey &&
    !e.repeat
  );
}

function isTextEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === "TEXTAREA" || target.tagName === "SELECT") return true;
  if (target.tagName === "INPUT") {
    const type = (target as HTMLInputElement).type.toLowerCase();
    return (
      type !== "checkbox" &&
      type !== "radio" &&
      type !== "button" &&
      type !== "submit" &&
      type !== "reset"
    );
  }
  return false;
}

export function useFileSelection(
  ordered: readonly FileEntry[],
  scope: string,
  disabled = false,
  onDelete?: (entries: FileEntry[]) => void,
) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);

  const visibleKeys = useMemo(
    () => new Set(ordered.map(fileEntryKey)),
    [ordered],
  );

  function clear() {
    setPicked((prev) => (prev.size ? new Set() : prev));
    anchor.current = null;
  }

  useLayoutEffect(clear, [scope]);

  useEffect(() => {
    if (anchor.current && !visibleKeys.has(anchor.current)) {
      anchor.current = null;
    }
    setPicked((prev) => {
      if (!prev.size) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const key of prev) {
        if (visibleKeys.has(key)) next.add(key);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [visibleKeys]);

  const selected = useMemo(
    () => ordered.filter((entry) => picked.has(fileEntryKey(entry))),
    [ordered, picked],
  );

  function selectAll() {
    if (!ordered.length) return;
    setPicked(new Set(ordered.map(fileEntryKey)));
    anchor.current = fileEntryKey(ordered[0]);
  }

  function toggle(entry: FileEntry, shift = false) {
    const key = fileEntryKey(entry);
    const end = ordered.findIndex((item) => fileEntryKey(item) === key);
    const start = anchor.current
      ? ordered.findIndex((item) => fileEntryKey(item) === anchor.current)
      : -1;
    setPicked((prev) => {
      const next = new Set(prev);
      if (shift && start !== -1 && end !== -1) {
        const [from, to] = start <= end ? [start, end] : [end, start];
        for (const item of ordered.slice(from, to + 1)) {
          next.add(fileEntryKey(item));
        }
      } else {
        if (next.has(key)) next.delete(key);
        else next.add(key);
        anchor.current = key;
      }
      return next;
    });
  }

  function click(entry: FileEntry, ctrl: boolean, shift: boolean): boolean {
    const key = fileEntryKey(entry);
    if (!ctrl && !shift) {
      anchor.current = key;
      return false;
    }
    const end = ordered.findIndex((item) => fileEntryKey(item) === key);
    const start = anchor.current
      ? ordered.findIndex((item) => fileEntryKey(item) === anchor.current)
      : -1;
    setPicked((prev) => {
      const next = new Set(shift && !ctrl ? [] : prev);
      if (shift && start !== -1 && end !== -1) {
        const [from, to] = start <= end ? [start, end] : [end, start];
        for (const item of ordered.slice(from, to + 1)) {
          next.add(fileEntryKey(item));
        }
      } else {
        if (next.has(key)) next.delete(key);
        else next.add(key);
        anchor.current = key;
      }
      return next;
    });
    return true;
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || disabled) return;
      if (
        document.querySelector("dialog[open], .surface, .choiceMenu, .dateMenu")
      ) {
        return;
      }
      if (isTextEditable(e.target)) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        (e.code === "KeyA" || e.key.toLowerCase() === "a")
      ) {
        if (!ordered.length) return;
        e.preventDefault();
        selectAll();
        return;
      }
      if (e.key === "Escape" && selected.length > 0) {
        e.preventDefault();
        clear();
        return;
      }
      if (
        e.key === "Delete" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        selected.length > 0 &&
        onDelete
      ) {
        e.preventDefault();
        onDelete(selected);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });

  function isSelected(entry: FileEntry): boolean {
    return picked.has(fileEntryKey(entry));
  }

  return {
    picked,
    selected,
    count: selected.length,
    isSelected,
    toggle,
    click,
    selectAll,
    clear,
  };
}

export type FileSelection = ReturnType<typeof useFileSelection>;

export function useFolderPaste(
  disabled: boolean,
  onFiles: (list: FileList) => void,
) {
  useEffect(() => {
    if (disabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable='true'], dialog[open]")
      )
        return;
      const files = e.clipboardData?.files;
      if (!files?.length) return;
      e.preventDefault();
      onFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [disabled, onFiles]);
}

export { useProgressiveSlice } from "../../hooks/use-progressive-slice";

export function buildFileTrashConfirm(
  count: number,
  ru: boolean,
  accept: () => Promise<void>,
): Confirmation {
  const m = getMessages(ru ? "ru" : "en");
  return {
    title: `${m.fileTrashTitle} (${count})`,
    message: m.fileTrashMessage,
    action: m.fileSelectionTrash,
    trash: true,
    accept,
  };
}

export function FileMoveDialog({
  count,
  options,
  current,
  ru,
  onClose,
  onSelect,
}: {
  count: number;
  options: [string, string][];
  current: string;
  ru: boolean;
  onClose: () => void;
  onSelect: (target: string) => void;
}) {
  const m = getMessages(ru ? "ru" : "en");
  const destinations = options.filter(([id]) => id !== current);
  return (
    <Actions
      title={`${m.fileMoveTitle} (${count})`}
      ru={ru}
      close={onClose}
      actions={destinations.map(([id, label]) => ({
        icon: Folder,
        label,
        run: () => onSelect(id),
      }))}
    />
  );
}
