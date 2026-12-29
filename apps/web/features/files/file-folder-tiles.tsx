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
  if (!ru) return count === 1 ? "1 file" : `${count} files`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} файл`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    return `${count} файла`;
  return `${count} файлов`;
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
    ? ru ? "Переименовать папку" : "Edit folder"
    : ru ? "Новая папка" : "New folder";
  return (
    <div
      className="folderModalBackdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="folderModalDialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <b>{title}</b>
          <button type="button" disabled={busy} onClick={onCancel} aria-label={ru ? "Закрыть" : "Close"}>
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
            aria-label={ru ? "Название папки файлов" : "File folder name"}
            placeholder={ru ? "Название папки" : "Folder name"}
            maxLength={80}
            value={editor.name}
            onChange={(e) => onChange({ ...editor, name: e.target.value })}
          />
          <div className="prop">
            <span>{ru ? "Родительская папка" : "Parent folder"}</span>
            <Choice
              label={ru ? "Родительская папка" : "Parent folder"}
              folder
              align="end"
              options={options}
              value={editor.parent ?? ""}
              change={(id) => onChange({ ...editor, parent: id || undefined })}
            />
          </div>
          <div className="actions">
            <button type="button" disabled={busy} onClick={onCancel}>
              {ru ? "Отмена" : "Cancel"}
            </button>
            <button className="primary" disabled={lock || !editor.name.trim()}>
              {ru ? "Сохранить" : "Save"}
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
    <div className="fileTiles">
      {folders.map((folder) => {
        const count = counts.get(folder.id) ?? 0;
        return (
          <div
            key={`folder:${folder.id}`}
            data-file-folder-id={folder.id}
            className={`fileTileFolder${over === folder.id ? " dropHere" : ""}`}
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
                <Folder />
              </span>
              <strong title={folder.name}>{folder.name}</strong>
              <div className="fileTileMeta">
                <small>{folderCountLabel(count, ru)}</small>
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
            className={selected ? "selected" : undefined}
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
                <div className="fileTileMeta">
                  {card.name !== file.name ? (
                    <small title={card.name}>{card.name}</small>
                  ) : (
                    <span />
                  )}
                  {hasKnownSize(file.size) && (
                    <small className="fileTileSize">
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
