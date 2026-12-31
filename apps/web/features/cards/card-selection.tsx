import { msg, t } from "../../locales";
import { useLayoutEffect, useRef, useState } from "react";
import { Copy, FolderInput, ListChecks, Trash2, X } from "lucide-react";
import type { Card, Language } from "../../../../packages/contracts";

export function useCardSelection(ordered: Card[], rev: number, scope: string) {
  const [picked, setPicked] = useState(
    () => new Map<Card["id"], { card: Card; rev: number }>(),
  );
  const [enabled, enable] = useState(false);
  const anchor = useRef<Card["id"] | null>(null);
  function clear() {
    if (picked.size) setPicked(new Map());
    enable(false);
    anchor.current = null;
  }
  useLayoutEffect(clear, [scope]);

  function select(
    card: Card,
    ctrl: boolean,
    shift: boolean,
    opened: Card["id"] | null,
  ) {
    if (!ctrl && !shift && !enabled) {
      anchor.current = card.id;
      return false;
    }
    const start = ordered.findIndex(
      (entry) => entry.id === (anchor.current ?? opened),
    );
    const end = ordered.findIndex((entry) => entry.id === card.id);
    const next = new Map(shift && !ctrl ? [] : picked);
    if (shift && start !== -1 && end !== -1) {
      anchor.current = ordered[start].id;
      for (const entry of ordered.slice(
        Math.min(start, end),
        Math.max(start, end) + 1,
      ))
        next.set(entry.id, picked.get(entry.id) ?? { card: entry, rev });
    } else {
      if (ctrl && !enabled && !picked.size && start !== -1 && start !== end) {
        const previous = ordered[start];
        next.set(previous.id, { card: previous, rev });
      }
      if (next.has(card.id)) next.delete(card.id);
      else next.set(card.id, { card, rev });
      anchor.current = card.id;
    }
    setPicked(next);
    enable(true);
    return true;
  }
  return { picked, enabled, enable, clear, select };
}

export function SelectionButton({
  lang,
  enabled,
  disabled,
  toggle,
}: {
  lang: Language;
  enabled: boolean;
  disabled: boolean;
  toggle: () => void;
}) {
  const label = msg(lang).selectCards;
  return (
    <button
      title={label}
      aria-pressed={enabled}
      disabled={disabled}
      onClick={toggle}
    >
      <ListChecks />
    </button>
  );
}

export function SelectionBar({
  lang,
  count,
  busy,
  copyIds,
  move,
  remove,
  clear,
}: {
  lang: Language;
  count: number;
  busy: boolean;
  copyIds?: () => void;
  move: () => void;
  remove: () => void;
  clear: () => void;
}) {
  const ru = lang === "ru";
  const clearLabel = msg(ru).cardsClearSelection;
  return (
    <div
      className="selectionBar sticky top-1.5 z-[1] bg-surface shadow-[0_3px_14px_#0006] flex items-center flex-wrap gap-2 my-2.5 py-1.5 px-2 border border-edge rounded-lg text-[13px] [&>button]:inline-flex [&>button]:items-center [&>button]:gap-1.5 [&>button]:py-1 [&>button]:px-2 [&>button:last-child]:ml-auto"
      role="group"
      aria-label={msg(ru).cardsSelectedCards}
    >
      <span role="status">
        {t(ru, "selectedCount", { count })}
      </span>
      {copyIds && (
        <button disabled={!count || busy} onClick={copyIds}>
          <Copy />
          {msg(ru).cardsCopyIds}
        </button>
      )}
      <button disabled={!count || busy} onClick={move}>
        <FolderInput />
        {msg(ru).cardsMoveSelected}
      </button>
      <button
        className="text-[#ff9999] hover:bg-[#ef44441a]"
        disabled={!count || busy}
        onClick={remove}
      >
        <Trash2 />
        {msg(ru).deleteSelected}
      </button>
      <button title={clearLabel} disabled={busy} onClick={clear}>
        <X />
      </button>
    </div>
  );
}
