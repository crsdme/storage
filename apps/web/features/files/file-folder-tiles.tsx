import { msg, t } from "../../locales";
import { ChevronRight, File, Folder, X } from "lucide-react";
import type { MouseEvent, MutableRefObject } from "react";
import type { Card, FileLayout } from "../../../../packages/contracts";
import { AttachmentImage, canPreview } from "./attachment-gallery";
import { formatFileSize, hasKnownSize } from "./file-view-controls";
import {
  fileEntryKey,
  isSpaceKey,
  useProgressiveSlice,
  type FileSelection,
} from "./file-selection";
import { Choice } from "../../components/inputs";
import { MODAL_BACKDROP_CLS, MODAL_DIALOG_CLS, PROP_ROW_CLS } from "../../components/ui";

export type FileEntry = {
  card: Card;
  file: Card["files"][number];
  index: number;
};

export type FolderDraft = {
  id: string;
  name: string;
  version: number;
  parent?: string;
};

function folderCountLabel(count: number, ru: boolean): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return t(ru, "fileCountOne", { count });
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    return t(ru, "fileCountFew", { count });
  return t(ru, "fileCountMany", { count });
}

export function FileFolderForm({
  editor,
  options,
  lock,
  busy,
  ru,
  onChange,
  onSubmit,
  onCancel,
}: {
  editor: FolderDraft;
  options: [string, string][];
  lock: boolean;
  busy: boolean;
  ru: boolean;
  onChange: (next: FolderDraft) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const title = editor.id
    ? msg(ru).sidebarEditFolder
    : msg(ru).filesNewFolder;
  return (
    <div
      className={MODAL_BACKDROP_CLS}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className={MODAL_DIALOG_CLS}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <b>{title}</b>
          <button type="button" disabled={busy} onClick={onCancel} aria-label={msg(ru).close}>
            <X />
          </button>
        </header>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              onCancel();
            }
          }}
        >
          <input
            className="itemTitle"
            autoFocus
            aria-label={msg(ru).sidebarFileFolderName}
            placeholder={msg(ru).sidebarFolderName}
            maxLength={80}
            value={editor.name}
            onChange={(e) => onChange({ ...editor, name: e.target.value })}
          />
          <div className={PROP_ROW_CLS}>
            <span>{msg(ru).sidebarParentFolder}</span>
            <Choice
              label={msg(ru).sidebarParentFolder}
              folder
              align="end"
              options={options}
              value={editor.parent ?? ""}
              change={(id) => onChange({ ...editor, parent: id || undefined })}
            />
          </div>
          <div className="actions">
            <button type="button" disabled={busy} onClick={onCancel}>
              {msg(ru).cancel}
            </button>
            <button className="primary" disabled={lock || !editor.name.trim()}>
              {msg(ru).save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function FileFolderButton({
  id,
  name,
  current,
  over,
  lock,
  folder,
  draggedRef,
  draggedFolderRef,
  highlight,
  onSelect,
  onDrop,
  onContextMenu,
}: {
  id: string;
  name: string;
  current: string;
  over: string | null;
  lock: boolean;
  folder?: FileLayout["folders"][number];
  draggedRef: MutableRefObject<FileEntry[]>;
  draggedFolderRef: MutableRefObject<FileLayout["folders"][number] | null>;
  highlight: (id: string | null) => void;
  onSelect: (id: string) => void;
  onDrop: (id: string) => void;
  onContextMenu?: (
    folder: FileLayout["folders"][number],
    e: MouseEvent,
  ) => void;
}) {
  return (
    <button
      type="button"
      disabled={lock}
      aria-current={id === current ? "location" : undefined}
      className={over === id ? "dropHere" : ""}
      onClick={() => onSelect(id)}
      onContextMenu={(e) => {
        if (!folder || !onContextMenu || lock) return;
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(folder, e);
      }}
      onDragOver={(e) => {
        if (draggedRef.current.length || draggedFolderRef.current) {
          e.preventDefault();
          highlight(id);
        }
      }}
      onDragLeave={() => highlight(null)}
      onDrop={(e) => {
        if (draggedRef.current.length || draggedFolderRef.current) {
          e.preventDefault();
          e.stopPropagation();
          highlight(null);
          onDrop(id);
        }
      }}
    >
      {id ? <ChevronRight /> : <Folder />}
      <span title={name}>{name}</span>
    </button>
  );
}

export function FileTilesGrid({
  folders,
  counts,
  entries,
  over,
  lock,
  ru,
  token,
  dragged,
  draggedFolder,
  selection,
  highlight,
  onSelectFolder,
  onDropOnFolder,
  onFolderContextMenu,
  onFileContextMenu,
  open,
  quickView,
}: {
  folders: readonly FileLayout["folders"][number][];
  counts: Map<string, number>;
  entries: FileEntry[];
  over: string | null;
  lock: boolean;
  ru: boolean;
  token?: string;
  dragged: MutableRefObject<FileEntry[]>;
  draggedFolder: MutableRefObject<FileLayout["folders"][number] | null>;
  selection: FileSelection;
  highlight: (id: string | null) => void;
  onSelectFolder: (id: string) => void;
  onDropOnFolder: (id: string) => void;
  onFolderContextMenu: (
    folder: FileLayout["folders"][number],
    e: MouseEvent,
  ) => void;
  onFileContextMenu: (
    entry: FileEntry,
    e: MouseEvent,
    opener?: HTMLButtonElement,
  ) => void;
  open: (id: Card["id"]) => void;
  quickView: (entry: FileEntry, opener?: HTMLButtonElement) => void;
}) {
  const { visible, hasMore, sentinelRef } = useProgressiveSlice(
    entries,
    `${entries.length}:${entries[0]?.file.hash ?? ""}`,
  );
  if (!folders.length && !entries.length) return null;
  return (
    <div className="fileTiles grid grid-cols-[repeat(auto-fill,minmax(min(155px,100%),1fr))] gap-2.5 [&>div]:min-w-0 [&>div]:bg-surface [&>div]:border [&>div]:border-edge [&>div]:rounded-[11px] [&>div]:p-[5px] [&>div>button:first-child]:block [&>div>button:first-child]:w-full [&>div>button:first-child]:cursor-grab [&>div>button:first-child]:text-left [&>div>button:first-child>span]:grid [&>div>button:first-child>span]:place-items-center [&>div>button:first-child>span]:aspect-[16/10] [&>div>button:first-child>span]:w-full [&>div>button:first-child>span]:bg-subtle [&>div>button:first-child>span]:rounded-[7px] [&>div>button:first-child>span]:mb-2 [&>div>button:first-child>span]:overflow-hidden [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_img]:rounded-[inherit] [&_img]:pointer-events-none [&>div>button:first-child_svg]:w-7 [&>div>button:first-child_svg]:h-7 [&>div>button:first-child_svg]:text-[#8096bc] [&_strong]:block [&_strong]:truncate [&_small]:block [&_small]:truncate [&_small]:text-muted [&_small]:mt-[3px]">
      {folders.map((folder) => {
        const count = counts.get(folder.id) ?? 0;
        return (
          <div
            key={`folder:${folder.id}`}
            data-file-folder-id={folder.id}
            className={
              "fileTileFolder relative [content-visibility:auto] [contain-intrinsic-size:0_175px] transition-colors hover:border-edge-strong " +
              (over === folder.id ? "bg-accent-soft border-accent/60" : "")
            }
            draggable={!lock}
            onDragStart={(e) => {
              draggedFolder.current = folder;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData(
                "application/x-storage-file-folder",
                folder.id,
              );
            }}
            onDragEnd={() => {
              draggedFolder.current = null;
              highlight(null);
            }}
            onDragOver={(e) => {
              if (dragged.current.length || draggedFolder.current) {
                e.preventDefault();
                highlight(folder.id);
              }
            }}
            onDragLeave={() => highlight(null)}
            onDrop={(e) => {
              if (dragged.current.length || draggedFolder.current) {
                e.preventDefault();
                e.stopPropagation();
                highlight(null);
                onDropOnFolder(folder.id);
              }
            }}
            onContextMenu={(e) => {
              if (lock) return;
              e.preventDefault();
              e.stopPropagation();
              onFolderContextMenu(folder, e);
            }}
          >
            <button
              type="button"
              title={folder.name}
              disabled={lock}
              onClick={() => onSelectFolder(folder.id)}
            >
              <span>
                <Folder className="!w-[34px] !h-[34px] text-[#91aedb]" />
              </span>
              <strong title={folder.name}>{folder.name}</strong>
              <div className="flex items-center justify-between gap-1.5 mt-[3px] min-w-0">
                <small className="!mt-0 min-w-0">{folderCountLabel(count, ru)}</small>
              </div>
            </button>
          </div>
        );
      })}
      {visible.map((entry) => {
        const { card, file } = entry;
        const key = fileEntryKey(entry);
        const selected = selection.isSelected(entry);
        return (
          <div
            key={key}
            data-file-key={key}
            className={
              "relative [content-visibility:auto] [contain-intrinsic-size:0_175px] transition-colors hover:border-edge-strong " +
              (selected ? "border-accent bg-accent-soft shadow-[0_0_0_1px_var(--blue)]" : "")
            }
            draggable={!lock}
            onDragStart={(e) => {
              dragged.current =
                selected && selection.count > 1 ? selection.selected : [entry];
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData(
                "application/x-storage-attachment",
                String(dragged.current.length),
              );
            }}
            onDragEnd={() => {
              dragged.current = [];
              highlight(null);
            }}
            onContextMenu={(e) => {
              if (lock) return;
              e.preventDefault();
              e.stopPropagation();
              const opener =
                e.currentTarget.querySelector<HTMLButtonElement>("button") ??
                undefined;
              onFileContextMenu(entry, e, opener);
            }}
          >
            <button
              type="button"
              title={card.name}
              disabled={lock}
              onClick={(e) => {
                if (
                  selection.click(entry, e.ctrlKey || e.metaKey, e.shiftKey)
                ) {
                  e.preventDefault();
                  return;
                }
                open(card.id);
              }}
              onDoubleClick={(e) => {
                if (canPreview(file, token)) {
                  e.preventDefault();
                  quickView(entry, e.currentTarget);
                }
              }}
              onKeyDown={(e) => {
                if (isSpaceKey(e)) {
                  e.preventDefault();
                  quickView(entry, e.currentTarget);
                }
              }}
            >
              <span>
                {canPreview(file, token) ? (
                  <AttachmentImage file={file} token={token} />
                ) : (
                  <File />
                )}
              </span>
              <strong title={file.name}>{file.name}</strong>
              {(card.name !== file.name || hasKnownSize(file.size)) && (
                <div className="flex items-center justify-between gap-1.5 mt-[3px] min-w-0">
                  {card.name !== file.name ? (
                    <small className="!mt-0 min-w-0" title={card.name}>{card.name}</small>
                  ) : (
                    <span />
                  )}
                  {hasKnownSize(file.size) && (
                    <small className="!mt-0 shrink-0 tabular-nums">
                      {formatFileSize(file.size, ru)}
                    </small>
                  )}
                </div>
              )}
            </button>
          </div>
        );
      })}
      {hasMore && (
        <div ref={sentinelRef} style={{ height: 1, gridColumn: "1 / -1" }} />
      )}
    </div>
  );
}
