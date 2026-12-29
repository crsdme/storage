import type React from "react";
import { Circle, FileText, Image, List } from "lucide-react";
import { Choice } from "../../components/inputs";
import { words } from "../../lib/data";
import { DescriptionField } from "../../components/description-field";
import { ListMetaPicker } from "../../components/list-meta-picker";
import { getListMeta } from "../../lib/ui-state";
import { useLibrary } from "../../contexts/library-context";
import { resolveListIcon } from "../../lib/list-appearance";
import {
  applyEntityTypeDefaults,
  getEntityTypes,
} from "../../lib/entity-types";
import { resolveEntityTypeId } from "../../../../packages/contracts";
import { CardProperties } from "./card-properties";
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
  missingDestination,
  original,
  folders,
  pathTo,
  pathLabel,
  busy,
  attach,
  submit,
  cancel,
  steps,
}: Props) {
  const ru = lang === "ru",
    t = words[lang];
  const { db } = useLibrary();
  const entityTypes = getEntityTypes(db.schema, lang);
  const activeTypeId = resolveEntityTypeId(draft);
  const folderOptions: [string, string][] = [
    "inbox",
    ...folders.map((f) => f[0]),
  ].map((k) => [k, pathLabel(k)]);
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
            {entityTypes.map((et) => {
              const Icon = resolveListIcon(et.icon);
              return (
                <button
                  key={et.id}
                  type="button"
                  aria-pressed={activeTypeId === et.id}
                  onClick={() => {
                    if (activeTypeId !== et.id)
                      update(applyEntityTypeDefaults(draft, et));
                  }}
                >
                  <Icon style={et.color ? { color: et.color } : undefined} />
                  {et.name}
                </button>
              );
            })}
          </div>
          <CardProperties
            card={draft}
            schema={db.schema}
            lang={lang}
            cards={db.items}
            folderOptions={folderOptions}
            immediate
            onUpdateCard={(next) => update({ ...draft, ...next })}
            onAttachFiles={(files, single) => {
              if (!files?.length) return;
              if (single && files.length > 1) {
                const dt = new DataTransfer();
                dt.items.add(files[0]);
                attach(dt.files);
              } else {
                attach(files);
              }
            }}
          />
          {missingDestination && (
            <small role="status">
              {ru
                ? "Исходная папка удалена. Для черновика выбрана папка «Входящие»."
                : "The original folder was deleted. Inbox is selected for this draft."}
            </small>
          )}
          {(draft.type === 31 || !!draft.steps?.length) && steps}
          <DescriptionField
            key={draft.id}
            body={draft.body}
            lang={lang}
            setBody={(body) =>
              update({ ...draft, body, bodyFormat: "markdown" })
            }
          />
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
