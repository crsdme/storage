import { File, Folder } from "lucide-react";
import type { MouseEvent, MutableRefObject } from "react";
import type { Card, FileLayout } from "../../../../packages/contracts";
import { AttachmentImage, canPreview } from "./attachment-gallery";
import type { FileEntry } from "./file-folder-tiles";
import {
  fileEntryKey,
  isSpaceKey,
  useProgressiveSlice,
  type FileSelection,
} from "./file-selection";
import { formatFileSize } from "./file-view-controls";

export function FileListView({
  folders,
  counts,
  entries,
  lock,
  ru,
  token,
  over,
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
  lock: boolean;
  ru: boolean;
  token?: string;
  over: string | null;
  dragged: MutableRefObject<FileEntry[]>;
  draggedFolder: MutableRefObject<FileLayout["folders"][number] | null>;
  selection: FileSelection;
  highlight: (id: string | null) => void;
  onSelectFolder: (id: string) => void;
  onDropOnFolder: (targetId: string) => void;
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
    <div className="fileList flex flex-col mt-2.5 border border-edge rounded-[11px] bg-surface overflow-hidden min-w-0" role="list">
      {folders.map((folder) => (
        <button
          key={`folder:${folder.id}`}
          data-file-folder-id={folder.id}
          type="button"
          role="listitem"
          disabled={lock}
          draggable={!lock}
          className={
            "fileListFolderRow flex items-center gap-2.5 w-full min-w-0 px-2.5 py-2 border-0 border-b border-edge last:border-b-0 rounded-none text-left cursor-grab hover:bg-[var(--row-hover)] " +
            (over === folder.id ? "bg-accent-soft text-accent" : "bg-transparent")
          }
          onClick={() => onSelectFolder(folder.id)}
          onContextMenu={(e) => {
            if (lock) return;
            e.preventDefault();
            e.stopPropagation();
            onFolderContextMenu(folder, e);
          }}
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
        >
          <Folder size={16} className="text-[#91aedb] shrink-0" />
          <span className="flex-1 min-w-0 truncate" title={folder.name}>{folder.name}</span>
          <small className="text-muted shrink-0 tabular-nums">{counts.get(folder.id) ?? 0}</small>
        </button>
      ))}
      {visible.map((entry) => {
        const { card, file } = entry;
        const key = fileEntryKey(entry);
        const selected = selection.isSelected(entry);
        const sizeText = formatFileSize(file.size, ru);
        return (
          <div
            key={key}
            data-file-key={key}
            role="listitem"
            className={
              "fileListRow [content-visibility:auto] [contain-intrinsic-size:46px] flex items-center justify-between gap-2 px-2.5 py-[5px] border-b border-edge last:border-b-0 min-w-0 hover:bg-[var(--row-hover)] " +
              (selected ? "bg-[var(--row-active)]" : "")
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
              className="flex items-center gap-2.5 flex-1 min-w-0 py-1 px-0.5 border-0 bg-transparent text-left cursor-grab"
              title={file.name}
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
              <span className="inline-flex items-center justify-center w-7 h-7 shrink-0 rounded-md bg-subtle overflow-hidden [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_img]:pointer-events-none [&_svg]:w-4 [&_svg]:h-4 [&_svg]:text-[#8096bc]">
                {canPreview(file, token) ? (
                  <AttachmentImage file={file} token={token} />
                ) : (
                  <File />
                )}
              </span>
              <span className="flex flex-col min-w-0 flex-1">
                <strong className="block truncate text-[13px] font-medium" title={file.name}>{file.name}</strong>
                {card.name !== file.name && (
                  <small className="block truncate text-[11.5px] text-muted mt-px" title={card.name}>{card.name}</small>
                )}
              </span>
            </button>
            <span className="fileListSize text-muted text-[12px] tabular-nums whitespace-nowrap text-right min-w-[58px] max-[1020px]:min-w-[48px]">{sizeText}</span>
          </div>
        );
      })}
      {hasMore && <div ref={sentinelRef} style={{ height: 1 }} />}
    </div>
  );
}
