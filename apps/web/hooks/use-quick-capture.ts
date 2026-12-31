import type React from "react";
import type { Card, ListViewDefinition, Snapshot } from "../../../packages/contracts";
import { emptyDraft, uid } from "../lib/api";
import { day } from "../lib/data";
import { getActiveListView } from "../lib/ui-state";
import { parseQuickInput } from "../lib/quick-parse";
import { uploadDirectToFolder } from "../lib/direct-upload";

export function useQuickCapture(ctx: {
  db: Snapshot;
  view: string;
  folder: string;
  container?: string;
  filter: number;
  calendar: boolean;
  board: boolean;
  organizing: boolean;
  searching: boolean;
  selectedDay: string;
  writing: boolean;
  busy: boolean;
  modal: string;
  quick: string;
  overrideKind: number | null;
  inboxInfo: Snapshot["inbox"];
  matches: (card: Card, view: string) => boolean;
  go: (key: string, pos?: number) => void;
  commit: (card: Card) => Promise<boolean>;
  attach: (list: FileList | null) => Promise<void>;
  setMissingDestination: (v: boolean) => void;
  setOriginal: (row: Snapshot["folders"][number] | null) => void;
  setOriginalNotes: (v: string) => void;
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
  setModal: (m: string) => void;
  setQuick: (v: string) => void;
  setQuickId: (id: Card["id"] | null) => void;
  setBusy: (b: boolean) => void;
  setError: (msg: string) => void;
  setFilter: (f: number) => void;
  setSelectedId: (id: Card["id"] | null) => void;
}) {
  const listViews = ctx.db.listViews?.[ctx.view];
  const activeViewId = getActiveListView(ctx.view);
  const activeView =
    listViews?.find((v) => v.id === activeViewId) ?? listViews?.[0];

  const defaultKind =
    activeView?.entityTypeId === "task" ||
    activeView?.kind === "calendar" ||
    activeView?.kind === "board" ||
    activeView?.dueFilter === "today"
      ? 31
      : activeView?.entityTypeId === "file" || ctx.view === "files"
        ? 33
        : ctx.filter === 9
          ? 32
          : ctx.filter;
  const quickKind = ctx.overrideKind ?? defaultKind;

  function freshCard(): Card {
    const targetFolder =
      activeView?.folderFilter === "__all__"
        ? "inbox"
        : activeView?.folderFilter || ctx.folder;
    return {
      id: uid(),
      name: "",
      body: "",
      author: "You",
      folder: targetFolder,
      type: defaultKind,
      ...(activeView?.entityTypeId
        ? { entityType: activeView.entityTypeId }
        : {}),
      due:
        activeView?.kind === "calendar"
          ? ctx.selectedDay
          : activeView?.dueFilter === "today"
            ? day()
            : "",
      star: Boolean(activeView?.starOnly),
      ...(activeView?.tagFilter ? { tags: [activeView.tagFilter] } : {}),
      files: [],
    };
  }

  const edit = (x?: Card) => {
    if (ctx.writing) return;
    ctx.setMissingDestination(false);
    ctx.setDraft(x || freshCard());
    ctx.setModal("edit");
  };

  const folderEditor = (key?: string, parent?: string) => {
    if (ctx.writing) return;
    const row = ctx.db.folders.find((f) => f[0] === key);
    ctx.setOriginal(row ?? null);
    const notes = row ? (ctx.db.folderNotes?.[row[0]] ?? "") : "";
    ctx.setOriginalNotes(notes);
    ctx.setDraft({
      ...emptyDraft(),
      body: notes,
      name: row?.[1] ?? "",
      parent: row?.[2] ?? parent ?? "",
      ...(!row ? { presetViews: [] } : {}),
    });
    ctx.setModal("folder");
  };

  function buildQuickCard(): Card {
    const base = freshCard();
    const parsed = parseQuickInput(ctx.quick);
    const hasDue = Boolean(parsed.due);
    const type = hasDue && quickKind === 32 ? 31 : quickKind;
    return {
      ...base,
      type,
      name: parsed.name || ctx.quick.trim(),
      due: parsed.due ?? base.due,
      ...(parsed.tags.length ? { tags: parsed.tags } : {}),
    };
  }

  const expandQuick = () => {
    const card = buildQuickCard();
    ctx.setQuickId(card.id);
    edit(card);
  };

  const addQuick = async () => {
    if (ctx.busy) return;
    if (!ctx.quick.trim() || quickKind === 33) return expandQuick();
    const card = buildQuickCard();
    ctx.setBusy(true);
    try {
      if (await ctx.commit(card)) {
        ctx.setQuick("");
        if (ctx.searching || !ctx.matches(card, ctx.view)) ctx.go(card.folder);
        else if (ctx.filter !== 9 && ctx.filter !== card.type) ctx.setFilter(9);
        ctx.setSelectedId(card.id);
      }
    } finally {
      ctx.setBusy(false);
    }
  };

  const importFiles = (list: FileList | null, target = ctx.folder) => {
    if ((!ctx.inboxInfo && !ctx.organizing) || !list?.length) return;
    if (ctx.writing) {
      if (ctx.modal === "edit") void ctx.attach(list);
      return;
    }
    if (ctx.organizing) {
      if (ctx.busy) return;
      ctx.setBusy(true);
      void uploadDirectToFolder(list, target, ctx.container, ctx.commit)
        .catch((err) => ctx.setError(String(err?.message || err)))
        .finally(() => ctx.setBusy(false));
      return;
    }
    edit({
      id: uid(),
      name: list[0].name,
      folder: target,
      type: 33,
      author: "You",
      files: [],
      body: "",
      due: "",
    });
    void ctx.attach(list);
  };

  return { quickKind, edit, folderEditor, expandQuick, addQuick, importFiles };
}
