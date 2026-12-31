import { msg } from "../../locales";
import React, { useState } from "react";
import { Check, ChevronDown, Circle, FileText, Image, List, Search } from "lucide-react";
import { Choice } from "../../components/inputs";
import { getMessages } from "../../lib/data";
import { DescriptionField } from "../../components/description-field";
import { ListIconGlyph, ListMetaPicker } from "../../components/list-meta-picker";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui";
import { COLOR_CHEVRON_CLS, COLOR_TRIGGER_CLS, COLOR_TRIGGER_VAL_CLS } from "../../components/ui/color-menu";
import { getListMeta } from "../../lib/ui-state";
import { useLibrary } from "../../contexts/library-context";
import {
  applyEntityTypeDefaults,
  getEntityTypes,
} from "../../lib/entity-types";
import { listPresets, resolveEntityTypeId } from "../../../../packages/contracts";
import { CardProperties } from "./card-properties";
import type {
  Card,
  Folder as FolderRow,
  Language,
  ListViewDefinition,
} from "../../../../packages/contracts";
export const types: Record<number, typeof Circle> = {
  31: Circle,
  32: FileText,
  33: Image,
};

type Draft = Card & {
  parent?: string;
  listIcon?: string;
  listColor?: string;
  presetViews?: ListViewDefinition[];
};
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
  attach: (list: FileList | null, propId?: string, single?: boolean) => void;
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
    m = getMessages(lang);
  const { db } = useLibrary();
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [typeQuery, setTypeQuery] = useState("");
  const entityTypes = getEntityTypes(db.schema, lang);
  const activeTypeId = resolveEntityTypeId(draft);
  const activeEt =
    entityTypes.find((et) => et.id === activeTypeId) ?? entityTypes[0];
  const showSteps =
    activeEt?.showSteps !== undefined
      ? activeEt.showSteps || !!draft.steps?.length
      : draft.type === 31 || !!draft.steps?.length;
  const filteredTypes = typeQuery.trim()
    ? entityTypes.filter((et) =>
        et.name.toLowerCase().includes(typeQuery.trim().toLowerCase()),
      )
    : entityTypes;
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
        placeholder={m.title}
        value={draft.name}
        onChange={(e) => update({ ...draft, name: e.target.value })}
      />
      {editingCard ? (
        <>
          {entityTypes.length <= 4 ? (
            <div className="kindTabs flex-wrap [&>button]:flex-[1_0_auto] [&>button]:whitespace-nowrap">
              {entityTypes.map((et) => (
                <button
                  key={et.id}
                  type="button"
                  aria-pressed={activeTypeId === et.id}
                  onClick={() => {
                    if (activeTypeId !== et.id)
                      update(applyEntityTypeDefaults(draft, et));
                  }}
                >
                  <ListIconGlyph icon={et.icon} color={et.color} />
                  <span>{et.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <Popover
              open={typeMenuOpen}
              onOpenChange={(next) => {
                setTypeMenuOpen(next);
                if (!next) setTypeQuery("");
              }}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  role="combobox"
                  aria-expanded={typeMenuOpen}
                  className={COLOR_TRIGGER_CLS}
                >
                  <span className={COLOR_TRIGGER_VAL_CLS}>
                    {activeEt && (
                      <ListIconGlyph icon={activeEt.icon} color={activeEt.color} />
                    )}
                    <span>{activeEt?.name ?? activeTypeId}</span>
                  </span>
                  <ChevronDown className={COLOR_CHEVRON_CLS} aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="folderPickerMenu p-0 w-[var(--radix-popover-trigger-width)]"
                align="start"
                sideOffset={6}
                collisionPadding={12}
              >
                <div className="folderPickerSearch">
                  <Search aria-hidden="true" />
                  <input
                    type="text"
                    autoFocus
                    placeholder={msg(ru).search}
                    value={typeQuery}
                    onChange={(e) => setTypeQuery(e.target.value)}
                  />
                </div>
                <div className="folderPickerList" role="listbox">
                  {filteredTypes.map((et) => {
                    const selected = activeTypeId === et.id;
                    return (
                      <button
                        key={et.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={"folderPickerItem" + (selected ? " active" : "")}
                        onClick={() => {
                          if (!selected) update(applyEntityTypeDefaults(draft, et));
                          setTypeMenuOpen(false);
                          setTypeQuery("");
                        }}
                      >
                        <ListIconGlyph icon={et.icon} color={et.color} />
                        <span>{et.name}</span>
                        {selected && <Check className="folderPickerCheck" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          )}
          <CardProperties
            card={draft}
            schema={db.schema}
            lang={lang}
            cards={db.items}
            folderOptions={folderOptions}
            immediate
            onUpdateCard={(next) => update({ ...draft, ...next })}
            onAttachFiles={(files, single, propId) => {
              if (!files?.length) return;
              attach(files, propId, single);
            }}
          />
          {missingDestination && (
            <small role="status">
              {msg(ru).cardsTheOriginalFolderWas}
            </small>
          )}
          {showSteps && steps}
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
          {!original && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-[var(--muted)]">
                {msg(ru).viewsPresetLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    update({
                      ...draft,
                      presetViews: [],
                      listIcon: "list",
                      listColor: "",
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] transition-colors ${
                    !draft.presetViews?.length
                      ? "border-[var(--blue)] bg-[var(--ui-accent-soft)] text-[var(--fg)]"
                      : "border-[var(--edge)] bg-[var(--subtle-bg)] text-[var(--fg-soft)] hover:bg-[var(--hover)]"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>{msg(ru).viewsPresetBlank}</span>
                </button>
                {listPresets(lang).map((preset) => {
                  const selected =
                    draft.presetViews?.[0]?.id === preset.views[0]?.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        update({
                          ...draft,
                          name: draft.name.trim() && !listPresets(lang).some((p) => p.name === draft.name.trim()) ? draft.name : preset.name,
                          listIcon: preset.icon,
                          listColor: preset.color,
                          presetViews: preset.views,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] transition-colors ${
                        selected
                          ? "border-[var(--blue)] bg-[var(--ui-accent-soft)] text-[var(--fg)]"
                          : "border-[var(--edge)] bg-[var(--subtle-bg)] text-[var(--fg-soft)] hover:bg-[var(--hover)]"
                      }`}
                    >
                      <ListIconGlyph icon={preset.icon} color={preset.color} fallback={List} />
                      <span>{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="prop">
            <span>
              <List />
              {m.parentFolder}
            </span>
            <Choice
              folder
              align="end"
              label={m.parentFolder}
              value={draft.parent || ""}
              options={[
                ["", m.none],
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
          aria-label={msg(ru).cardsListNotes}
          placeholder={
            msg(ru).cardsDescriptionDecisionsAndAgreements
          }
          maxLength={8000}
          value={draft.body}
          onChange={(event) => update({ ...draft, body: event.target.value })}
        />
      )}
      <div className="actions">
        <button disabled={busy} type="button" onClick={cancel}>
          {m.cancel}
        </button>
        <button disabled={busy || !draft.name.trim()} className="primary">
          {busy ? "…" : m.save}
        </button>
      </div>
    </form>
  );
}
