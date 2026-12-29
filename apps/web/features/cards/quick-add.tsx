import { msg, t } from "../../locales";
import { ArrowLeftRight, ArrowUp, Expand, Folder, Paperclip } from "lucide-react";
import type { Shortcuts } from "../../../../packages/contracts/shortcuts";
import type { Messages } from "../../locales";
import { matchesShortcut, shortcutLabel } from "../../components/shortcuts";

export function QuickAddBar({
  quick,
  busy,
  ru,
  m,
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
  m: Messages;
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
        placeholder={msg(ru).cardsAddAnItem}
        aria-label={m.newItem}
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
        <button title={m.addFiles} disabled={busy} onClick={onAttachClick}>
          <Paperclip />
        </button>
        <button
          title={t(ru, "openEditorShortcut", {
            shortcut: shortcutLabel(shortcuts.expandQuick),
          })}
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
          <span className="kind">
            {quickKind === 31 ? m.task : quickKind === 32 ? m.note : m.file}
          </span>
        ) : (
          <button
            disabled={busy}
            title={msg(ru).cardsSwitchItemType}
            onClick={onToggleKind}
          >
            <ArrowLeftRight />
            {quickKind === 31 ? m.task : quickKind === 32 ? m.note : m.file}
          </button>
        )}
        <button
          disabled={busy}
          className="round"
          title={msg(ru).cardsAddEnter2}
          onClick={onAddQuick}
        >
          <ArrowUp />
        </button>
      </div>
    </div>
  );
}
