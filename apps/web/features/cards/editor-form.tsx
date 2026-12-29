import type React from "react";
import {
  ChevronRight,
  Circle,
  FileText,
  Image,
  List,
  Paperclip,
} from "lucide-react";
import { Choice, DateField } from "../../components/inputs";
import { localTime } from "../calendar/calendar";
import { words } from "../../lib/data";
import { DescriptionField } from "../../components/description-field";
import { CardTemplates } from "./card-templates";
import { RepeatField } from "../../components/repeat-field";
import { ColorPicker } from "../../components/color-label";
import { ListMetaPicker } from "../../components/list-meta-picker";
import { getListMeta } from "../../lib/ui-state";
import type {
  Card,
  Folder as FolderRow,
  Language,
} from "../../../../packages/contracts";
export const types: Record<number, typeof Circle> = {
  31: Circle,
  32: FileText,
  33: Image,
};

type Draft = Card & { parent?: string; listIcon?: string; listColor?: string };
type Props = {
  draft: Draft;
  update: (next: Draft) => void;
  lang: Language;
  editingCard: boolean;
  newCard: boolean;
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
  links: React.ReactNode;
};
export function EditorForm({
  draft,
  update,
  lang,
  editingCard,
  newCard,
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
  links,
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
                      update({
                        ...draft,
                        type: n,
                        due: "",
                        done: false,
                        repeat: null,
                      });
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
              <List />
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
              change={(due) =>
                update({ ...draft, due, repeat: due ? draft.repeat : null })
              }
            />
          )}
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
          <details
            className="editorMore"
            open={
              !!(
                draft.tags?.length ||
                draft.color ||
                draft.repeat ||
                draft.remind ||
                draft.linkedIds?.length
              )
            }
          >
            <summary>
              <ChevronRight className="disclosureChevron" />
              <span>{ru ? "Дополнительно" : "More options"}</span>
            </summary>
            <div className="editorMoreBody">
              {newCard && !busy && (
                <CardTemplates draft={draft} update={update} ru={ru} />
              )}
              <label className="prop cardTags">
                <span>{ru ? "Теги" : "Tags"}</span>
                <input
                  placeholder={ru ? "Через запятую" : "Separate with commas"}
                  value={draft.tags?.join(",") ?? ""}
                  onChange={(event) =>
                    update({ ...draft, tags: event.target.value.split(",") })
                  }
                />
              </label>
              <ColorPicker
                color={draft.color}
                ru={ru}
                change={(color) => update({ ...draft, color })}
              />
              {draft.type === 31 && (
                <RepeatField draft={draft} update={update} ru={ru} />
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
              {links}
            </div>
          </details>
        </>
      ) : (
        <>
          <div className="prop">
            <span>
              <List />
              {t[77]}
            </span>
            <Choice
              folder
              label={t[77]}
              value={draft.parent || ""}
              options={[
                ["", t[78]],
                ...folders
                  .filter(
                    ([k]) => !original || !pathTo(k).includes(original[0]),
                  )
                  .map(([k]): [string, string] => [k, pathLabel(k)]),
              ]}
              change={(parent) => update({ ...draft, parent })}
            />
          </div>
          <ListMetaPicker
            ru={ru}
            icon={
              draft.listIcon ??
              (original ? getListMeta(original[0]).icon : undefined) ??
              "list"
            }
            color={
              draft.listColor ??
              (original ? getListMeta(original[0]).color : undefined) ??
              ""
            }
            onIcon={(listIcon) => update({ ...draft, listIcon })}
            onColor={(listColor) => update({ ...draft, listColor })}
          />
        </>
      )}
      {!editingCard && (
        <textarea
          aria-label={ru ? "Заметки списка" : "List notes"}
          placeholder={
            ru
              ? "Описание, решения и договорённости"
              : "Description, decisions and agreements"
          }
          maxLength={8000}
          value={draft.body}
          onChange={(event) => update({ ...draft, body: event.target.value })}
        />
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
