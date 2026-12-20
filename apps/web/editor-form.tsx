import type React from "react";
import { Circle, FileText, Image, Folder, Paperclip } from "lucide-react";
import { Choice, DateField } from "./inputs";
import { localTime } from "./calendar";
import { words } from "./data";
import { DescriptionField } from "./description-field";
import type {
  Card,
  Folder as FolderRow,
  Language,
} from "../../packages/contracts";
export const types: Record<number, typeof Circle> = {
  31: Circle,
  32: FileText,
  33: Image,
};

type Draft = Card & { parent?: string };
type Props = {
  draft: Draft;
  update: (next: Draft) => void;
  lang: Language;
  editingCard: boolean;
  missingDestination: boolean;
  original: FolderRow | null;
  folders: FolderRow[];
  pathTo: (key: string) => string[];
  pathLabel: (key: string) => string;
  live: boolean;
  busy: boolean;
  chooser: React.RefObject<HTMLInputElement | null>;
  attach: (list: FileList | null) => void;
  submit: React.FormEventHandler<HTMLFormElement>;
  cancel: () => void;
  steps: React.ReactNode;
  attachments: React.ReactNode;
};
export function EditorForm({
  draft,
  update,
  lang,
  editingCard,
  missingDestination,
  original,
  folders,
  pathTo,
  pathLabel,
  live,
  busy,
  chooser,
  attach,
  submit,
  cancel,
  steps,
  attachments,
}: Props) {
  const ru = lang === "ru",
    t = words[lang];
  return (
    <form
      className="form"
      onSubmit={submit}
      key={String(draft.id)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (editingCard) attach(e.dataTransfer.files);
      }}
    >
      <input
        className="itemTitle"
        required
        autoFocus
        placeholder={t[36]}
        value={draft.name}
        onChange={(e) => update({ ...draft, name: e.target.value })}
      />
      {editingCard ? (
        <>
          <div className="kindTabs">
            {[32, 31, 33].map((n) => {
              const Icon = types[n];
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={draft.type === n}
                  onClick={() => {
                    if (n !== draft.type)
                      update({ ...draft, type: n, due: "", done: false });
                  }}
                >
                  <Icon />
                  {t[n]}
                </button>
              );
            })}
          </div>
          <DescriptionField
            key={draft.id}
            body={draft.body}
            markdown={draft.bodyFormat === "markdown"}
            lang={lang}
            setBody={(body) => update({ ...draft, body })}
            setMarkdown={(enabled) =>
              update({ ...draft, bodyFormat: enabled ? "markdown" : undefined })
            }
          />
          <div className="prop">
            <span>
              <Folder />
              {t[18]}
            </span>
            <Choice
              folder
              label={t[18]}
              value={draft.folder}
              options={["inbox", ...folders.map((f) => f[0])].map((k) => [
                k,
                pathLabel(k),
              ])}
              change={(folder) => update({ ...draft, folder })}
            />
          </div>
          {missingDestination && (
            <small role="status">
              {ru
                ? "Исходная папка удалена. Для черновика выбрана папка «Входящие»."
                : "The original folder was deleted. Inbox is selected for this draft."}
            </small>
          )}
          {draft.type === 31 && (
            <DateField
              label={t[21]}
              russian={ru}
              value={draft.due}
              change={(due) => update({ ...draft, due })}
            />
          )}
          <DateField
            alarm
            label={t[83]}
            russian={ru}
            value={localTime(draft.remind)}
            change={(v) =>
              update({
                ...draft,
                remind: v ? new Date(v).toISOString() : "",
              })
            }
          />
          {draft.remind && <small>{live ? t[85] : t[86]}</small>}
          {(draft.type === 31 || !!draft.steps?.length) && steps}

          <input
            hidden
            type="file"
            multiple
            ref={chooser}
            onChange={(e) => {
              attach(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="attachFiles"
            onClick={() => chooser.current?.click()}
          >
            <Paperclip />
            {t[41]}
          </button>
          {attachments}
        </>
      ) : (
        <div className="prop">
          <span>
            <Folder />
            {t[77]}
          </span>
          <Choice
            label={t[77]}
            value={draft.parent || ""}
            options={[
              ["", t[78]],
              ...folders
                .filter(([k]) => !original || !pathTo(k).includes(original[0]))
                .map(([k]): [string, string] => [k, pathLabel(k)]),
            ]}
            change={(parent) => update({ ...draft, parent })}
          />
        </div>
      )}
      <div className="actions">
        <button disabled={busy} type="button" onClick={cancel}>
          {t[26]}
        </button>
        <button disabled={busy || !draft.name.trim()} className="primary">
          {busy ? "…" : t[25]}
        </button>
      </div>
    </form>
  );
}
