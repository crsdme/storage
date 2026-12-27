import { ArrowLeftRight, ArrowUp, Expand, Folder, Paperclip } from "lucide-react";
import type { Shortcuts } from "../../../../packages/contracts/shortcuts";
import { matchesShortcut, shortcutLabel } from "../../components/shortcuts";

export function QuickAddBar({
  quick,
  busy,
  ru,
  t,
  shortcuts,
  view,
  board,
  quickKind,
  folderName,
  onQuickChange,
  onExpand,
  onAttachClick,
  onPasteFiles,
  onAddQuick,
  onToggleKind,
}: {
  quick: string;
  busy: boolean;
  ru: boolean;
  t: Record<number, string>;
  shortcuts: Shortcuts;
  view: string;
  board: boolean;
  quickKind: number;
  folderName: string;
  onQuickChange: (value: string) => void;
  onExpand: () => void;
  onAttachClick: () => void;
  onPasteFiles?: (files: FileList | null) => void;
  onAddQuick: () => void;
  onToggleKind: () => void;
}) {
  return (
    <div className="quick">
      <input
        maxLength={512}
        readOnly={busy}
        value={quick}
        placeholder={ru ? "Добавить запись…" : "Add an item…"}
        aria-label={t[35]}
        onChange={(e) => onQuickChange(e.target.value)}
        onPaste={(e) => {
          if (busy || !onPasteFiles) return;
          const files = e.clipboardData?.files;
          if (files && files.length > 0) {
            e.preventDefault();
            onPasteFiles(files);
          }
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.repeat || busy) return;
          if (matchesShortcut(e.nativeEvent, shortcuts.expandQuick)) {
            e.preventDefault();
            onExpand();
          } else if (
            e.key === "Enter" &&
            !e.ctrlKey &&
            !e.altKey &&
            !e.metaKey &&
            !e.shiftKey
          ) {
            e.preventDefault();
            onAddQuick();
          }
        }}
      />
      <div className="quickTools">
        <button title={t[41]} disabled={busy} onClick={onAttachClick}>
          <Paperclip />
        </button>
        <button
          title={
            ru
              ? "Открыть редактор (" +
                shortcutLabel(shortcuts.expandQuick) +
                ")"
              : "Expand editor (" +
                shortcutLabel(shortcuts.expandQuick) +
                ")"
          }
          disabled={busy}
          onClick={onExpand}
        >
          <Expand />
        </button>
        <span className="destination">
          <Folder />
          {folderName}
        </span>
        {view === "today" || view === "tasks" || board || quickKind === 33 ? (
          <span className="kind">{t[quickKind]}</span>
        ) : (
          <button
            disabled={busy}
            title={ru ? "Сменить тип записи" : "Switch item type"}
            onClick={onToggleKind}
          >
            <ArrowLeftRight />
            {t[quickKind]}
          </button>
        )}
        <button
          disabled={busy}
          className="round"
          title={ru ? "Добавить (Enter)" : "Add (Enter)"}
          onClick={onAddQuick}
        >
          <ArrowUp />
        </button>
      </div>
    </div>
  );
}
