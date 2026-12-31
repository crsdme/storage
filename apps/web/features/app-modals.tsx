import { msg } from "../locales";
import React, { useEffect, useState } from "react";
import { Bell, FolderPlus, Pencil, Plus, X } from "lucide-react";
import type {
  Attachment,
  Card,
  Language,
  ListViewDefinition,
  Preferences,
  Snapshot,
} from "../../../packages/contracts";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import type { useDesktop } from "../components/desktop";
import { api, live, previewToken, uid } from "../lib/api";
import { saveShortcuts } from "../components/shortcuts";
import { seed } from "../lib/data";
import { ConfirmDialog, type Confirmation } from "../components/confirm-dialog";
import {
  MODAL_BACKDROP_CLS,
  MODAL_DIALOG_CLS,
  RIGHT_SHEET_CLS,
  RIGHT_SHEET_HEADER_CLS,
  RightPanelGrip,
} from "../components/ui";
import { OperationDialog } from "../components/operation-dialog";
import { FolderDelete } from "../components/folder-delete";
import type { FolderTarget } from "../components/app-popup";
import { SettingsPanel, type SettingsPage } from "./settings/settings-panel";
import { RemindersView } from "../components/reminders-modal";
import { EditorForm } from "./cards/editor-form";
import { LinkEditor } from "./cards/card-links";
import { CardSteps } from "../components/card-steps";
import { CardAttachments } from "./cards/card-attachments";
import type { Messages } from "../locales";
import type { RemoteSnapshot } from "../hooks/use-library-sync";

export function AppModals(props: {
  db: Snapshot;
  lang: Language;
  ru: boolean;
  m: Messages;
  modal: string;
  busy: boolean;
  confirmation: Confirmation | null;
  reviewSeq: number | null;
  folderDeletion: FolderTarget | null;
  folderDeletionIssue: string;
  settingsPage: SettingsPage;
  prefs: Preferences;
  desktop: ReturnType<typeof useDesktop>;
  inboxInfo: Snapshot["inbox"];
  deliveryError?: string;
  shortcuts: Shortcuts;
  labels: string[];
  folderLabel: string;
  reminderLabel: string;
  paletteLabel: string;
  alarms: (Card & { remind: string })[];
  past: (Card & { remind: string })[];
  upcoming: (Card & { remind: string })[];
  draft: Card & {
    parent?: string;
    listIcon?: string;
    listColor?: string;
    presetViews?: ListViewDefinition[];
  };
  missingDestination: boolean;
  original: Snapshot["folders"][number] | null;
  chooser: React.RefObject<HTMLInputElement | null>;
  validDestination: (key: string) => boolean;
  pathTo: (key?: string) => string[];
  pathLabel: (key: string) => string;
  folderName: (key?: string) => string;
  reminderTime: (v: string | number) => string;
  ask: (req: Confirmation | null) => void;
  reviewEvent: (seq: number | null) => void;
  setFolderDeletion: (target: FolderTarget | null) => void;
  setModal: (m: string) => void;
  setSelectedId: (id: Card["id"] | null) => void;
  setShortcuts: (next: Shortcuts) => void;
  setLanguage: (lang: Language) => void;
  setError: (msg: string) => void;
  setDraft: React.Dispatch<
    React.SetStateAction<
      Card & {
        parent?: string;
        listIcon?: string;
        listColor?: string;
        presetViews?: ListViewDefinition[];
      }
    >
  >;
  setMissingDestination: (v: boolean) => void;
  choosePage: (page: SettingsPage) => void;
  togglePref: (key: keyof Preferences) => void;
  selectDay: (d: string) => void;
  go: (key: string, pos?: number) => void;
  resetNav: () => void;
  edit: (card?: Card) => void;
  applyRemote: (data: RemoteSnapshot) => void;
  change: (op: string, arg?: object) => Promise<boolean>;
  save: (next: Snapshot, waitForCommit?: boolean) => Promise<boolean>;
  deleteFolder: () => Promise<void>;
  commit: (card: Card) => Promise<boolean>;
  attach: (list: FileList | null, propId?: string, single?: boolean) => Promise<void>;
  submit: (e: React.FormEvent) => Promise<void>;
  downloadAttachment: (file: Attachment) => Promise<void>;
}) {
  const { db, lang, ru, m, modal, busy, draft } = props;
  const { folders, items } = db;
  const [shownModal, setShownModal] = useState(modal);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (modal && modal !== "settings") {
      setShownModal(modal);
      setClosing(false);
      return;
    }
    if (shownModal && shownModal !== "settings") {
      if (props.prefs.motionless) {
        setShownModal("");
        setClosing(false);
        return;
      }
      setClosing(true);
      const timer = window.setTimeout(() => {
        setShownModal("");
        setClosing(false);
      }, 135);
      return () => window.clearTimeout(timer);
    }
  }, [modal, shownModal, props.prefs.motionless]);

  const activeModal = modal && modal !== "settings" ? modal : shownModal;

  return (
    <>
      {props.confirmation && (
        <ConfirmDialog
          request={props.confirmation}
          ru={ru}
          close={() => props.ask(null)}
        />
      )}
      {props.reviewSeq !== null && (
        <OperationDialog
          seq={props.reviewSeq}
          lang={lang}
          api={api}
          path={props.pathLabel}
          close={() => props.reviewEvent(null)}
          recover={(old) => {
            props.reviewEvent(null);
            props.edit({ ...old, id: uid(), time: undefined, author: "You" });
          }}
          undo={async (seq, count) => {
            props.applyRemote(
              await api("undoOperation", {
                seq,
                count,
                rev: db.rev,
                delta: true,
              }),
            );
            props.setSelectedId(null);
          }}
        />
      )}
      {props.folderDeletion && (
        <FolderDelete
          lang={lang}
          path={props.folderDeletion.path}
          issue={props.folderDeletionIssue}
          busy={busy}
          close={() => props.setFolderDeletion(null)}
          remove={props.deleteFolder}
        />
      )}
      {modal === "settings" && (
        <SettingsPanel
          sidebarLabels={[...props.labels, msg(ru).trash]}
          lang={lang}
          prefs={props.prefs}
          toggle={props.togglePref}
          settingsPage={props.settingsPage}
          choosePage={props.choosePage}
          live={live}
          desktop={props.desktop}
          inboxInfo={props.inboxInfo}
          reminderLabel={props.reminderLabel}
          paletteLabel={props.paletteLabel}
          shortcuts={props.shortcuts}
          updateShortcuts={async (next) => {
            if (live && !(await props.change("shortcuts", { shortcuts: next })))
              return;
            if (!live) saveShortcuts(next);
            props.setShortcuts(next);
          }}
          busy={busy}
          close={() => props.setModal("")}
          setLanguage={async (code) => {
            if (!live || (await props.change("language", { language: code })))
              props.setLanguage(code);
          }}
          openInbox={() => api("openInbox").catch((e) => props.setError(e.message))}
          resetDemo={() =>
            props.ask({
              title: m.resetDemoConfirm,
              action: m.resetDemo,
              accept: () => {
                props.save(seed());
                props.resetNav();
                props.go("studio", 0);
                props.setSelectedId(1);
                props.setModal("");
              },
            })
          }
        />
      )}
      {activeModal && activeModal !== "settings" && (
        <div
          className={
            (activeModal === "folder"
              ? MODAL_BACKDROP_CLS
              : "surface " + activeModal + " " + RIGHT_SHEET_CLS) +
            (closing ? " closing" : "")
          }
          onClick={
            activeModal === "folder"
              ? (e) => {
                  if (e.target === e.currentTarget && !busy) props.setModal("");
                }
              : undefined
          }
        >
        {activeModal !== "folder" && (
          <RightPanelGrip label={msg(ru).resizePanel} />
        )}
        <div
          className={activeModal === "folder" ? MODAL_DIALOG_CLS : "flex flex-col flex-1 min-h-0"}
          role={activeModal === "folder" ? "dialog" : "region"}
          aria-modal={activeModal === "folder" ? true : undefined}
          aria-label={
            activeModal === "folder"
              ? m.newFolder
              : activeModal === "alarms"
                ? props.reminderLabel
                : m.newItem
          }
        >
          <header className={activeModal === "folder" ? undefined : RIGHT_SHEET_HEADER_CLS}>
            {activeModal === "alarms" ? (
              <Bell />
            ) : activeModal === "folder" ? (
              <FolderPlus />
            ) : items.some((y) => y.id === draft.id) ? (
              <Pencil />
            ) : (
              <Plus />
            )}
            <span>
              {activeModal === "alarms"
                ? props.reminderLabel
                : activeModal === "folder"
                  ? props.original
                    ? props.folderLabel
                    : m.newFolder
                  : items.some((y) => y.id === draft.id)
                    ? m.edit
                    : m.newItem}
            </span>
            <div className="actions">
              <button
                type="button"
                title={m.close}
                disabled={busy}
                onClick={() => props.setModal("")}
              >
                <X />
              </button>
            </div>
          </header>
          {activeModal === "alarms" ? (
            <RemindersView
              ru={ru}
              deliveryError={props.deliveryError}
              notificationsEnabled={props.prefs.notifications}
              alarms={props.alarms}
              past={props.past}
              upcoming={props.upcoming}
              reminderTime={props.reminderTime}
              folderName={props.folderName}
              onOpen={(item, dayStr) => {
                props.setModal("");
                props.selectDay(dayStr);
                props.go(item.folder || "inbox");
                props.setSelectedId(item.id);
              }}
              onClear={(item) => void props.commit({ ...item, remind: "" })}
            />
          ) : (
            <EditorForm
              links={
                <LinkEditor
                  card={draft}
                  cards={items}
                  ru={ru}
                  pathLabel={props.pathLabel}
                  change={(linkedIds) => props.setDraft({ ...draft, linkedIds })}
                />
              }
              draft={draft}
              update={(next) => {
                if (next.folder !== draft.folder)
                  props.setMissingDestination(false);
                props.setDraft(next);
              }}
              missingDestination={props.missingDestination}
              lang={lang}
              editingCard={activeModal === "edit"}
              newCard={!items.some((item) => item.id === draft.id)}
              original={props.original}
              folders={folders}
              pathTo={props.pathTo}
              pathLabel={props.pathLabel}
              live={live}
              busy={busy}
              chooser={props.chooser}
              attach={props.attach}
              submit={props.submit}
              cancel={() => props.setModal("")}
              steps={
                <CardSteps
                  item={draft}
                  editing={true}
                  ru={ru}
                  removeLabel={m.remove}
                  onUpdate={(steps) => props.setDraft({ ...draft, steps })}
                />
              }
              attachments={
                <CardAttachments
                  files={draft.files}
                  lang={lang}
                  token={previewToken}
                  download={props.downloadAttachment}
                  remove={(index) =>
                    props.setDraft({
                      ...draft,
                      files: draft.files.filter((_, i) => i !== index),
                    })
                  }
                />
              }
            />
          )}
        </div>
        </div>
      )}
    </>
  );
}
