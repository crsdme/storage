import { msg, t, toLang } from "../../locales";
import { useRef, useState, type MouseEvent } from "react";
import { Plus } from "lucide-react";
import type { Attachment, Card, FileLayout } from "../../../../packages/contracts";
import type { Confirmation } from "../../components/confirm-dialog";
import { AttachmentGallery, canPreview } from "./attachment-gallery";
import { canQuickView } from "./file-preview-media";
import { FileContextMenu, type FileContextTarget } from "./file-context-menu";
import { buildFolderState, validateFolderDraft } from "./file-folder-model";
import {
  FileFolderButton,
  FileFolderForm,
  FileTilesGrid,
  type FileEntry,
  type FolderDraft,
} from "./file-folder-tiles";
import { FileListView } from "./file-list-view";
import {
  FileMoveDialog,
  buildFileTrashConfirm,
  fileEntryKey,
  useFileSelection,
  useFolderPaste,
} from "./file-selection";
import {
  FileViewControls,
  loadFileViewPrefs,
  saveFileViewPrefs,
  type FileViewPrefs,
} from "./file-view-controls";

export function FileFolders({
  cards,
  layout,
  current,
  select,
  configure,
  moveFiles,
  trashFiles,
  open,
  ask,
  add,
  ru,
  token,
  disabled,
}: {
  cards: Card[];
  layout: FileLayout;
  current: string;
  select: (id: string) => void;
  configure: (layout: FileLayout) => Promise<void>;
  moveFiles: (entries: FileEntry[], container: string) => Promise<boolean>;
  trashFiles: (entries: FileEntry[]) => Promise<boolean>;
  open: (id: Card["id"]) => void;
  ask: (request: Confirmation) => void;
  add: (list: FileList | null) => void;
  ru: boolean;
  token?: string;
  disabled: boolean;
}) {
  const { folders } = layout;
  const [editor, edit] = useState<FolderDraft | null>(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [movingEntries, setMovingEntries] = useState<FileEntry[] | null>(null);
  const [contextMenu, setContextMenu] = useState<FileContextTarget | null>(null);
  const [gallery, setGallery] = useState<{
    images: Attachment[];
    start: number;
    opener?: HTMLButtonElement | null;
  } | null>(null);
  const [over, highlight] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<FileViewPrefs>(loadFileViewPrefs);
  const picker = useRef<HTMLInputElement>(null);
  const updatePrefs = (next: FileViewPrefs) => {
    setPrefs(next);
    saveFileViewPrefs(next);
  };
  const {
    byId,
    active,
    path,
    hasChildrenOf,
    root,
    options,
    counts,
    sortedChildren,
    sortedEntries,
  } = buildFolderState(cards, layout, current, prefs, ru);
  const lock = disabled || busy;
  const selection = useFileSelection(sortedEntries, current, lock, requestTrash);
  useFolderPaste(lock || !!editor || !!gallery || !!movingEntries, add);
  const dragged = useRef<FileEntry[]>([]);
  const draggedFolder = useRef<(typeof folders)[number] | null>(null);

  async function moveBatch(items: FileEntry[], key: string, clear = true) {
    if (disabled || busy || !items.length || key === current) return;
    wait(true);
    try {
      const ok = await moveFiles(items, key);
      if (ok) {
        fail("");
        if (clear) selection.clear();
      }
    } finally {
      wait(false);
    }
  }

  function requestTrash(items: FileEntry[]) {
    if (lock || !items.length) return;
    ask(
      buildFileTrashConfirm(items.length, ru, async () => {
        if (await trashFiles(items)) selection.clear();
      }),
    );
  }

  function quickView(entry: FileEntry, opener?: HTMLButtonElement) {
    if (lock) return;
    if (canPreview(entry.file, token)) {
      const previewable = sortedEntries.filter((x) =>
        canPreview(x.file, token),
      );
      const start = previewable.findIndex(
        (x) => fileEntryKey(x) === fileEntryKey(entry),
      );
      if (start !== -1) {
        setGallery({ images: previewable.map((x) => x.file), start, opener });
        return;
      }
    }
    if (canQuickView(entry.file, token)) {
      setGallery({ images: [entry.file], start: 0, opener });
      return;
    }
    open(entry.card.id);
  }

  function requestRemoveFolder(folder: FileLayout["folders"][number]) {
    if (hasChildrenOf(folder.id)) return;
    ask({
      title: t(ru, "deleteFolderConfirm", { name: folder.name }),
      message: msg(ru).filesFilesStayOnTheir,
      action: msg(ru).filesDeleteFolder,
      trash: true,
      accept: async () => {
        await configure({
          ...layout,
          folders: folders.filter((f) => f.id !== folder.id),
        });
        if (current === folder.id) select(folder.parent ?? "");
        edit(null);
      },
    });
  }

  async function submit(draft = editor, navigate = true) {
    if (!draft || busy || disabled) return;
    const validated = validateFolderDraft(layout, draft, ru);
    if (validated.error) {
      fail(validated.error);
      return;
    }
    if (!validated.next || !validated.id) return;
    wait(true);
    try {
      await configure(validated.next);
      edit(null);
      fail("");
      if (navigate) select(validated.id);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }

  function handleDrop(id: string) {
    const source = draggedFolder.current;
    draggedFolder.current = null;
    if (source && folders.includes(source) && source.id !== id && id !== current) {
      void submit(
        { ...source, parent: id || undefined, version: layout.version },
        false,
      );
    } else if (dragged.current.length) {
      const items = dragged.current;
      dragged.current = [];
      void moveBatch(items, id);
      return;
    }
    dragged.current = [];
  }

  function selectFolder(id: string) {
    select(id);
    edit(null);
    setMovingEntries(null);
    setContextMenu(null);
    setGallery(null);
    fail("");
  }

  const openFolderMenu = (folder: FileLayout["folders"][number], e: MouseEvent) =>
    setContextMenu({ kind: "folder", folder, point: { left: e.clientX, top: e.clientY } });
  const openFileMenu = (entry: FileEntry, e: MouseEvent, opener?: HTMLButtonElement) =>
    setContextMenu({ kind: "file", entry, opener, point: { left: e.clientX, top: e.clientY } });

  const viewProps = {
    folders: sortedChildren,
    counts,
    entries: sortedEntries,
    over,
    lock,
    ru,
    token,
    dragged,
    draggedFolder,
    selection,
    highlight,
    onSelectFolder: selectFolder,
    onDropOnFolder: handleDrop,
    onFolderContextMenu: openFolderMenu,
    onFileContextMenu: openFileMenu,
    open,
    quickView,
  };

  const crumb = (id: string, name: string) => (
    <FileFolderButton
      key={id}
      id={id}
      name={name}
      current={current}
      over={over}
      lock={lock}
      folder={byId.get(id)}
      draggedRef={dragged}
      draggedFolderRef={draggedFolder}
      highlight={highlight}
      onSelect={selectFolder}
      onDrop={handleDrop}
      onContextMenu={openFolderMenu}
    />
  );

  return (
    <div
      className="fileFolders min-w-0 min-h-[calc(100%-56px)] [&_button]:gap-1.5 [&_button]:text-[13px] [&_p]:text-muted [&_p]:py-4"
      onContextMenu={(e) => {
        if (lock) return;
        if (
          e.target instanceof HTMLElement &&
          e.target.closest("input, textarea, form")
        )
          return;
        e.preventDefault();
        setContextMenu({
          kind: "empty",
          point: { left: e.clientX, top: e.clientY },
        });
      }}
    >
      <input
        hidden
        multiple
        type="file"
        ref={picker}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="flex items-center justify-between gap-2 flex-wrap my-2.5 mb-3 min-w-0">
        <div
          className="filePath flex items-center flex-wrap gap-0.5 min-w-0 [&>button]:text-muted [&>button]:bg-transparent [&>button]:border [&>button]:border-transparent [&>button]:py-[5px] [&>button]:px-[7px] [&>button]:max-w-full [&>button:hover]:border-edge-strong [&>button:hover]:text-fg [&>button[aria-current]]:text-fg [&>button[aria-current]]:font-semibold [&>button.dropHere]:bg-accent-soft [&>button.dropHere]:text-accent [&>button.dropHere]:border-accent [&_span]:max-w-[220px] [&_span]:truncate"
          role="group"
          aria-label={msg(ru).filesFolderPath}
        >
          {crumb("", root)}
          {path(current).map((f) => crumb(f.id, f.name))}
        </div>
        <div className="ml-auto flex items-center gap-1.5 flex-wrap min-w-0">
          <FileViewControls
            prefs={prefs}
            ru={ru}
            disabled={lock}
            onChange={updatePrefs}
          />
          <button
            type="button"
            className="inline-flex items-center justify-center min-h-8 min-w-8 p-1.5 rounded-[9px] border border-edge bg-surface text-muted hover:text-fg hover:border-edge-strong"
            disabled={lock}
            aria-label={msg(ru).filesFolderActions}
            title={msg(ru).filesNewFolderAddFiles}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setContextMenu({
                kind: "empty",
                point: { left: rect.left, top: rect.bottom + 4 },
              });
            }}
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
      {movingEntries && movingEntries.length > 0 && (
        <FileMoveDialog
          count={movingEntries.length}
          options={options}
          current={current}
          ru={ru}
          onClose={() => setMovingEntries(null)}
          onSelect={(target) => {
            const batch = movingEntries;
            setMovingEntries(null);
            void moveBatch(batch, target);
          }}
        />
      )}
      {editor && (
        <FileFolderForm
          editor={editor}
          options={options.filter(
            ([id]) => !editor.id || !path(id).some((f) => f.id === editor.id),
          )}
          lock={lock}
          busy={busy}
          ru={ru}
          onChange={edit}
          onSubmit={() => void submit()}
          onCancel={() => {
            edit(null);
            fail("");
          }}
        />
      )}
      {error && <small role="alert">{error}</small>}
      {!sortedEntries.length && !sortedChildren.length && (
        <p>
          {msg(ru).filesAddFilesOrDrop}
        </p>
      )}
      {prefs.mode === "list" ? (
        <FileListView {...viewProps} />
      ) : (
        <FileTilesGrid {...viewProps} />
      )}
      {contextMenu && (
        <FileContextMenu
          target={contextMenu}
          active={active}
          hasChildrenOf={hasChildrenOf}
          canMove={options.some(([id]) => id !== current)}
          selection={selection}
          ru={ru}
          token={token}
          close={() => setContextMenu(null)}
          onOpenFolder={selectFolder}
          onCreateFolder={(parentId) => {
            fail("");
            edit({
              id: "",
              name: "",
              parent: parentId || undefined,
              version: layout.version,
            });
          }}
          onAddFiles={() => picker.current?.click()}
          onRenameFolder={(folder) => {
            fail("");
            edit({ ...folder, version: layout.version });
          }}
          onRemoveFolder={requestRemoveFolder}
          onQuickView={quickView}
          onOpenCard={(entry) => open(entry.card.id)}
          onMoveEntries={(items) => setMovingEntries(items)}
          onTrashEntries={requestTrash}
        />
      )}
      {gallery && (
        <AttachmentGallery
          {...gallery}
          lang={toLang(ru)}
          token={token}
          close={() => setGallery(null)}
        />
      )}
    </div>
  );
}
