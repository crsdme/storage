import { useRef, useState } from "react";
import {
  ChevronRight,
  File,
  Folder,
  FolderPlus,
  Paperclip,
  Pencil,
  Trash2,
} from "lucide-react";
import type { Card, FileLayout } from "../../packages/contracts";
import { AttachmentImage, canPreview } from "./attachment-gallery";
import { Choice } from "./inputs";
import type { Confirmation } from "./confirm-dialog";

export function FileFolders({
  cards,
  layout,
  current,
  select,
  configure,
  save,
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
  save: (card: Card) => Promise<boolean>;
  open: (id: Card["id"]) => void;
  ask: (request: Confirmation) => void;
  add: (list: FileList | null) => void;
  ru: boolean;
  token?: string;
  disabled: boolean;
}) {
  const { folders } = layout;
  const byId = new Map(folders.map((f) => [f.id, f]));
  const active = byId.get(current);
  const children = folders.filter((f) => (f.parent ?? "") === current);
  function path(id: string) {
    const result: typeof folders = [];
    for (let f = byId.get(id); f; f = byId.get(f.parent ?? "")) result.push(f);
    return result.reverse();
  }
  const [editor, edit] = useState<{
    id: string;
    name: string;
    version: number;
    parent?: string;
  } | null>(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [over, highlight] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const root = ru ? "Мои файлы" : "My files";
  const options: [string, string][] = [];
  const counts = new Map(children.map((f) => [f.id, 0]));
  const branch = new Map<string, string>();
  for (const folder of folders) {
    const route = path(folder.id);
    options.push([folder.id, route.map((f) => f.name).join(" / ")]);
    const child = route.find((f) => (f.parent ?? "") === current);
    if (child) branch.set(folder.id, child.id);
  }
  options.sort((a, b) => a[1].localeCompare(b[1]));
  options.unshift(["", root]);
  const entries = cards
    .flatMap((card) => card.files.map((file, index) => ({ card, file, index })))
    .filter(({ file }) => {
      const key =
        file.container && byId.has(file.container) ? file.container : "";
      const child = branch.get(key);
      if (child) counts.set(child, counts.get(child)! + 1);
      return key === current;
    });
  const dragged = useRef<(typeof entries)[number] | null>(null);
  async function move(entry: (typeof entries)[number], key: string) {
    if (disabled || busy || key === current) return;
    const { card, index } = entry;
    if (!cards.includes(card)) {
      fail(
        ru
          ? "Карточка изменилась. Повторите перенос."
          : "Card changed. Try moving again.",
      );
      return;
    }
    wait(true);
    try {
      await save({
        ...card,
        files: card.files.map((file, i) =>
          i === index ? { ...file, container: key || undefined } : file,
        ),
      });
    } finally {
      wait(false);
    }
  }
  const draggedFolder = useRef<(typeof folders)[number] | null>(null);
  async function submit(draft = editor, navigate = true) {
    if (!draft || busy || disabled) return;
    const name = draft.name.trim();
    if (!name) return;
    if (
      folders.some(
        (f) =>
          f.id !== draft.id &&
          f.parent === draft.parent &&
          f.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      fail(
        ru ? "Выберите другое название папки." : "Choose another folder name.",
      );
      return;
    }
    if (layout.version !== draft.version) {
      fail(
        ru
          ? "Список изменился. Откройте редактор заново."
          : "Folder list changed. Reopen the editor.",
      );
      return;
    }
    const id = draft.id || crypto.randomUUID();
    const folder = { id, name, parent: draft.parent };
    wait(true);
    try {
      await configure({
        version: layout.version,
        folders: draft.id
          ? folders.map((f) => (f.id === id ? folder : f))
          : [...folders, folder],
      });
      edit(null);
      fail("");
      if (navigate) select(id);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const create = ru ? "Новая папка файлов" : "New file folder";
  const rename = ru ? "Переименовать папку файлов" : "Rename file folder";
  const remove = ru ? "Удалить папку файлов" : "Delete file folder";
  const lock = disabled || busy;
  function destination(id: string, name: string, crumb = false) {
    return (
      <button
        key={id}
        disabled={lock}
        aria-current={id === current ? "location" : undefined}
        draggable={!crumb && !lock}
        onDragStart={(e) => {
          draggedFolder.current = byId.get(id) ?? null;
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("application/x-storage-file-folder", id);
        }}
        onDragEnd={() => {
          draggedFolder.current = null;
          highlight(null);
        }}
        className={over === id ? "dropHere" : ""}
        onClick={() => {
          select(id);
          edit(null);
          fail("");
        }}
        onDragOver={(e) => {
          if (dragged.current || draggedFolder.current) {
            e.preventDefault();
            highlight(id);
          }
        }}
        onDragLeave={() => highlight(null)}
        onDrop={(e) => {
          if (dragged.current || draggedFolder.current) {
            e.preventDefault();
            e.stopPropagation();
            highlight(null);
            const source = draggedFolder.current;
            draggedFolder.current = null;
            if (
              source &&
              folders.includes(source) &&
              source.id !== id &&
              id !== current
            ) {
              void submit(
                { ...source, parent: id || undefined, version: layout.version },
                false,
              );
            } else if (dragged.current) void move(dragged.current, id);
            dragged.current = null;
          }
        }}
      >
        {crumb && id ? <ChevronRight /> : <Folder />}
        <span title={name}>{name}</span>
        {!crumb && <small>{counts.get(id)}</small>}
      </button>
    );
  }
  return (
    <div className="fileFolders">
      <div className="fileBins">
        <div
          className="filePath"
          role="group"
          aria-label={ru ? "Путь к папке" : "Folder path"}
        >
          {destination("", root, true)}
          {path(current).map((f) => destination(f.id, f.name, true))}
        </div>
      </div>
      <div className="fileActions">
        <button
          disabled={lock}
          onClick={() => {
            fail("");
            edit({
              id: "",
              name: "",
              parent: current || undefined,
              version: layout.version,
            });
          }}
        >
          <FolderPlus />
          {create}
        </button>
        <button disabled={lock} onClick={() => picker.current?.click()}>
          <Paperclip />
          {ru ? "Добавить файлы" : "Add files"}
        </button>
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
        {active && (
          <>
            <button
              title={rename}
              disabled={lock}
              onClick={() => {
                fail("");
                edit({ ...active, version: layout.version });
              }}
            >
              <Pencil />
            </button>
            <button
              aria-label={remove}
              title={
                children.length
                  ? ru
                    ? "Сначала переместите подпапки"
                    : "Move subfolders first"
                  : remove
              }
              disabled={lock || children.length > 0}
              onClick={() =>
                ask({
                  title: ru
                    ? `Удалить папку «${active.name}»?`
                    : `Delete folder “${active.name}”?`,
                  message: ru
                    ? "Файлы останутся в карточках и появятся в корне «Моих файлов»."
                    : "Files stay on their cards and return to the top level of My files.",
                  action: ru ? "Удалить папку" : "Delete folder",
                  trash: true,
                  accept: async () => {
                    await configure({
                      ...layout,
                      folders: folders.filter((f) => f.id !== current),
                    });
                    select(active.parent ?? "");
                    edit(null);
                  },
                })
              }
            >
              <Trash2 />
            </button>
          </>
        )}
      </div>
      {editor && (
        <form
          className="columnRow"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              edit(null);
              fail("");
            }
          }}
        >
          <input
            autoFocus
            aria-label={ru ? "Название папки файлов" : "File folder name"}
            placeholder={ru ? "Название папки" : "Folder name"}
            maxLength={80}
            value={editor.name}
            onChange={(e) => edit({ ...editor, name: e.target.value })}
          />
          <Choice
            label={ru ? "Родительская папка" : "Parent folder"}
            folder
            options={options.filter(
              ([id]) => !editor.id || !path(id).some((f) => f.id === editor.id),
            )}
            value={editor.parent ?? ""}
            change={(id) => edit({ ...editor, parent: id || undefined })}
          />
          <button disabled={lock || !editor.name.trim()}>
            {ru ? "Сохранить" : "Save"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              edit(null);
              fail("");
            }}
          >
            {ru ? "Отмена" : "Cancel"}
          </button>
        </form>
      )}
      {error && <small role="alert">{error}</small>}
      {children.length > 0 && (
        <div className="fileBins fileChildren">
          {children.map((f) => destination(f.id, f.name))}
        </div>
      )}
      {!entries.length && !children.length && (
        <p>
          {ru
            ? "Добавьте файлы или перетащите их из Проводника."
            : "Add files or drop them here from Explorer."}
        </p>
      )}
      <div className="fileTiles">
        {entries.map((entry) => {
          const { card, file, index } = entry;
          return (
            <div
              key={card.id + ":" + index}
              draggable={!lock}
              onDragStart={(e) => {
                dragged.current = entry;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData(
                  "application/x-storage-attachment",
                  "file",
                );
              }}
              onDragEnd={() => {
                dragged.current = null;
                highlight(null);
              }}
            >
              <button
                title={card.name}
                disabled={lock}
                onClick={() => open(card.id)}
              >
                <span>
                  {canPreview(file, token) ? (
                    <AttachmentImage file={file} token={token} />
                  ) : (
                    <File />
                  )}
                </span>
                <strong title={file.name}>{file.name}</strong>
                {card.name !== file.name && <small>{card.name}</small>}
              </button>
              <Choice
                label={(ru ? "Папка файла " : "Folder for ") + file.name}
                options={options}
                value={current}
                change={(key) => void move(entry, key)}
                align="start"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
