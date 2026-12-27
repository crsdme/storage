import {
  Eye,
  FileText,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Paperclip,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import type { FileLayout } from "../../../../packages/contracts";
import { Actions, type Action, type Point } from "../../components/commands";
import { getMessages } from "../../locales";
import { canPreview } from "./attachment-gallery";
import type { FileEntry } from "./file-folder-tiles";
import type { FileSelection } from "./file-selection";

export type FileContextTarget =
  | { kind: "file"; entry: FileEntry; point: Point; opener?: HTMLButtonElement }
  | { kind: "folder"; folder: FileLayout["folders"][number]; point: Point }
  | { kind: "empty"; point: Point };

export function FileContextMenu({
  target,
  active,
  hasChildrenOf,
  canMove,
  selection,
  ru,
  token,
  close,
  onOpenFolder,
  onCreateFolder,
  onAddFiles,
  onRenameFolder,
  onRemoveFolder,
  onQuickView,
  onOpenCard,
  onMoveEntries,
  onTrashEntries,
}: {
  target: FileContextTarget;
  active?: FileLayout["folders"][number];
  hasChildrenOf: (id: string) => boolean;
  canMove: boolean;
  selection: FileSelection;
  ru: boolean;
  token?: string;
  close: () => void;
  onOpenFolder: (id: string) => void;
  onCreateFolder: (parentId?: string) => void;
  onAddFiles: () => void;
  onRenameFolder: (folder: FileLayout["folders"][number]) => void;
  onRemoveFolder: (folder: FileLayout["folders"][number]) => void;
  onQuickView: (entry: FileEntry, opener?: HTMLButtonElement) => void;
  onOpenCard: (entry: FileEntry) => void;
  onMoveEntries: (entries: FileEntry[]) => void;
  onTrashEntries: (entries: FileEntry[]) => void;
}) {
  const m = getMessages(ru ? "ru" : "en");
  const actions: Action[] = [];

  if (target.kind === "file") {
    const { entry, opener } = target;
    const batch =
      selection.isSelected(entry) && selection.count > 1
        ? selection.selected
        : [entry];
    const multi = batch.length > 1;
    if (!multi) {
      if (canPreview(entry.file, token)) {
        actions.push({
          label: ru ? "Просмотр" : "Quick view",
          icon: Eye,
          run: () => onQuickView(entry, opener),
        });
      }
      actions.push({
        label: ru ? "Открыть карточку" : "Open card",
        icon: FileText,
        run: () => onOpenCard(entry),
      });
    }
    if (canMove) {
      actions.push({
        label: multi
          ? `${m.fileSelectionMove} (${batch.length})`
          : m.fileSelectionMove,
        icon: FolderInput,
        run: () => onMoveEntries(batch),
      });
    }
    actions.push({
      label: multi
        ? `${m.fileSelectionTrash} (${batch.length})`
        : m.fileSelectionTrash,
      icon: Trash2,
      danger: true,
      run: () => onTrashEntries(batch),
    });
    if (selection.count > 0) {
      actions.push({
        label: m.fileSelectionClear,
        icon: X,
        run: () => selection.clear(),
      });
    }
  } else if (target.kind === "folder") {
    const { folder } = target;
    actions.push({
      label: ru ? "Открыть" : "Open",
      icon: FolderOpen,
      run: () => onOpenFolder(folder.id),
    });
    actions.push({
      label: ru ? "Новая подпапка" : "New subfolder",
      icon: FolderPlus,
      run: () => onCreateFolder(folder.id),
    });
    actions.push({
      label: ru ? "Переименовать" : "Rename",
      icon: Pencil,
      run: () => onRenameFolder(folder),
    });
    if (!hasChildrenOf(folder.id)) {
      actions.push({
        label: ru ? "Удалить папку" : "Delete folder",
        icon: Trash2,
        danger: true,
        run: () => onRemoveFolder(folder),
      });
    }
  } else {
    actions.push({
      label: ru ? "Новая папка" : "New folder",
      icon: FolderPlus,
      run: () => onCreateFolder(active?.id),
    });
    actions.push({
      label: ru ? "Добавить файлы" : "Add files",
      icon: Paperclip,
      run: () => onAddFiles(),
    });
    if (active) {
      actions.push({
        label: ru ? "Переименовать папку" : "Rename folder",
        icon: Pencil,
        run: () => onRenameFolder(active),
      });
      if (!hasChildrenOf(active.id)) {
        actions.push({
          label: ru ? "Удалить папку" : "Delete folder",
          icon: Trash2,
          danger: true,
          run: () => onRemoveFolder(active),
        });
      }
    }
    if (selection.count > 0) {
      if (canMove) {
        actions.push({
          label: `${m.fileSelectionMove} (${selection.count})`,
          icon: FolderInput,
          run: () => onMoveEntries(selection.selected),
        });
      }
      actions.push({
        label: `${m.fileSelectionTrash} (${selection.count})`,
        icon: Trash2,
        danger: true,
        run: () => onTrashEntries(selection.selected),
      });
      actions.push({
        label: m.fileSelectionClear,
        icon: X,
        run: () => selection.clear(),
      });
    }
  }

  return (
    <Actions
      actions={actions}
      title={ru ? "Действия" : "Actions"}
      point={target.point}
      close={close}
      ru={ru}
    />
  );
}
