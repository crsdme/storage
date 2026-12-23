import { File } from "lucide-react";
import type { MutableRefObject } from "react";
import type { Card } from "../../../../packages/contracts";
import { AttachmentImage, canPreview } from "./attachment-gallery";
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
  return (
    <form
      className="columnRow"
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
        autoFocus
        aria-label={ru ? "Название папки файлов" : "File folder name"}
        placeholder={ru ? "Название папки" : "Folder name"}
        maxLength={80}
        value={editor.name}
        onChange={(e) => onChange({ ...editor, name: e.target.value })}
      />
      <Choice
        label={ru ? "Родительская папка" : "Parent folder"}
        folder
        options={options}
        value={editor.parent ?? ""}
        change={(id) => onChange({ ...editor, parent: id || undefined })}
      />
      <button disabled={lock || !editor.name.trim()}>
        {ru ? "Сохранить" : "Save"}
      </button>
      <button type="button" disabled={busy} onClick={onCancel}>
        {ru ? "Отмена" : "Cancel"}
      </button>
    </form>
  );
}

export function FileTilesGrid({
  entries,
  current,
  options,
  lock,
  ru,
  token,
  dragged,
  highlight,
  open,
  move,
}: {
  entries: FileEntry[];
  current: string;
  options: [string, string][];
  lock: boolean;
  ru: boolean;
  token?: string;
  dragged: MutableRefObject<FileEntry | null>;
  highlight: (id: string | null) => void;
  open: (id: Card["id"]) => void;
  move: (entry: FileEntry, key: string) => void;
}) {
  return (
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
              e.dataTransfer.setData("application/x-storage-attachment", "file");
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
              change={(key) => move(entry, key)}
              align="start"
            />
          </div>
        );
      })}
    </div>
  );
}
