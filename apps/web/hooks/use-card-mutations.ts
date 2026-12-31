import { msg } from "../locales";
import { useRef } from "react";
import type React from "react";
import {
  emptySidebarConfig,
  type Attachment,
  type Card,
  type Language,
  type ListViewDefinition,
  type Snapshot,
  type TrashEntry,
} from "../../../packages/contracts";
import { scheduleTask } from "../../../packages/contracts/repeat";
import {
  normalizeTags,
  tagError,
  validTags,
} from "../../../packages/contracts/tags";
import { api, live, token } from "../lib/api";
import { getListMetaMap, setListMeta } from "../lib/ui-state";
import type { Messages } from "../locales";
import type { RemoteSnapshot } from "./use-library-sync";

export function useCardMutations(ctx: {
  db: Snapshot;
  lang: Language;
  ru: boolean;
  m: Messages;
  busy: boolean;
  modal: string;
  draft: Card & {
    parent?: string;
    listIcon?: string;
    listColor?: string;
    presetViews?: ListViewDefinition[];
  };
  original: Snapshot["folders"][number] | null;
  inboxInfo: Snapshot["inbox"];
  container?: string;
  quickId: Card["id"] | null;
  calendar: boolean;
  organizing: boolean;
  searching: boolean;
  view: string;
  validDestination: (key: string) => boolean;
  matches: (card: Card, view: string) => boolean;
  reveal: (key?: string) => void;
  go: (key: string, pos?: number) => void;
  saveFolder: (
    previous: Snapshot["folders"][number] | null,
    title: string,
    parent?: string,
    notes?: string,
    presetViews?: ListViewDefinition[],
  ) => Promise<string | boolean | void>;
  applyRemote: (data: RemoteSnapshot) => void;
  change: (op: string, arg?: object) => Promise<boolean>;
  save: (next: Snapshot, waitForCommit?: boolean) => Promise<boolean>;
  setBusy: (b: boolean) => void;
  setError: (msg: string) => void;
  setModal: (m: string) => void;
  setSelectedId: (id: Card["id"] | null) => void;
  setFilter: (f: number) => void;
  setDraft: React.Dispatch<React.SetStateAction<Card & { parent?: string }>>;
  setQuick: (v: string) => void;
  setQuickId: (id: Card["id"] | null) => void;
  onCardCommit?: (prev: Card | undefined, next: Card) => void;
}) {
  const { db, lang, ru, m } = ctx;
  const { items, events } = db;
  const submitting = useRef(false);

  async function commit(x: Card) {
    const old = items.find((y) => y.id === x.id);
    if (live) {
      const ok = await ctx.change("put", { item: x });
      if (ok) ctx.onCardCommit?.(old, x);
      return ok;
    }
    const stamp = Date.now(),
      next = { ...x, time: stamp };
    try {
      scheduleTask(next, old, new Date(stamp));
    } catch (error) {
      ctx.setError(error.message);
      return false;
    }
    if (next.done || next.type !== 31) delete next.inProgress;
    if (!next.inProgress) delete next.boardColumn;
    const event = {
      ...next,
      author: "You",
      files: undefined,
      action: old ? 49 : 50,
    };
    ctx.save({
      ...db,
      items: [next, ...items.filter((y) => y.id !== x.id)],
      events: [event, ...events],
      undo: { id: x.id, old },
    });
    ctx.onCardCommit?.(old, next);
    return true;
  }

  async function restoreCard(entry: TrashEntry) {
    const folder = ctx.validDestination(entry.folder) ? entry.folder : "inbox";
    if (live) {
      ctx.applyRemote(
        await api("restoreCard", { seq: entry.seq, rev: db.rev, delta: true }),
      );
    } else {
      const old = db.trash?.find((row) => row.card.id === entry.id)?.card;
      if (!old || items.some((item) => item.id === entry.id))
        throw Error(
          msg(ru).cardsCardNoLongerIn,
        );
      if (
        !(await ctx.save(
          {
            ...db,
            items: [{ ...old, folder }, ...items],
            trash: db.trash?.filter((row) => row.card.id !== entry.id),
            events: [
              {
                id: old.id,
                name: old.name,
                folder,
                time: Date.now(),
                author: "You",
                action: 50,
                restored: true,
              },
              ...events,
            ],
            undo: { id: entry.id, restored: true },
          },
          true,
        ))
      )
        throw Error(m.saveFailed);
    }
    ctx.reveal(folder);
    ctx.go(folder);
    ctx.setSelectedId(entry.id);
  }

  function undo() {
    if (live) {
      ctx.change("undo").then((ok) => {
        if (ok) ctx.setSelectedId(null);
      });
      return;
    }
    const { old, id, restored } = db.undo!;
    const card = items.find((item) => item.id === id);
    ctx.save({
      ...db,
      trash:
        restored && card
          ? [{ card, time: Date.now() }, ...(db.trash ?? [])]
          : db.trash?.filter((row) => row.card.id !== id),
      items: [...(old ? [old] : []), ...items.filter((x) => x.id !== id)],
      events: [{ ...events[0], action: 28, time: Date.now() }, ...events],
      undo: null,
    });
    ctx.setSelectedId(null);
  }

  async function attach(
    list: FileList | null,
    propId?: string,
    single?: boolean,
  ) {
    if (!list || !list.length) return;
    const rawFiles = Array.from(list);
    const files = single ? rawFiles.slice(0, 1) : rawFiles;
    const mergeFiles = (d: Card & { parent?: string }, added: Attachment[]) => {
      const nextFiles = [...d.files, ...added];
      if (!propId || propId === "files") {
        return {
          ...d,
          files: single ? added : nextFiles,
          name: d.name || added[0]?.name || "",
        };
      }
      const prevNames = Array.isArray(d.props?.[propId])
        ? (d.props![propId] as string[])
        : [];
      const addedNames = added.map((f) => f.name);
      const nextNames = single
        ? addedNames.slice(0, 1)
        : [...prevNames, ...addedNames.filter((n) => !prevNames.includes(n))];
      return {
        ...d,
        files: nextFiles,
        props: { ...(d.props ?? {}), [propId]: nextNames },
        name: d.name || added[0]?.name || "",
      };
    };
    if (live && ctx.inboxInfo) {
      const added = files.map((local) => ({
        container: ctx.container,
        name: local.name,
        size: local.size,
        local,
      }));
      ctx.setDraft((d) => mergeFiles(d, added));
      return;
    }
    if (files.some((f) => (f.size ?? 0) > 5242880)) return ctx.setError(m.demoFileLimit);
    ctx.setBusy(true);
    try {
      const added = await Promise.all(
        files.map(
          (f) =>
            new Promise<Attachment>((ok, no) => {
              const r = new FileReader();
              r.onerror = no;
              r.onload = () =>
                ok({
                  name: f.name,
                  url: String(r.result),
                  container: ctx.container,
                });
              r.readAsDataURL(f);
            }),
        ),
      );
      ctx.setDraft((d) => mergeFiles(d, added));
    } catch {
      ctx.setError(m.saveFailed);
    } finally {
      ctx.setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ctx.draft.name.trim() || ctx.busy || submitting.current) return;
    submitting.current = true;
    try {
      if (ctx.modal === "folder") {
        const savedKey = await ctx.saveFolder(
          ctx.original,
          ctx.draft.name.trim(),
          ctx.draft.parent,
          ctx.draft.body.trim(),
          ctx.draft.presetViews,
        );
        if (!savedKey) return;
        if (
          typeof savedKey === "string" &&
          (ctx.draft.listIcon !== undefined || ctx.draft.listColor !== undefined)
        ) {
          const prevMap = {
            ...getListMetaMap(),
            ...(ctx.db.sidebarConfig?.listMeta ?? {}),
          };
          const prevEntry = prevMap[savedKey] ?? {};
          const nextEntry = {
            icon: ctx.draft.listIcon !== undefined ? ctx.draft.listIcon : prevEntry.icon,
            color: ctx.draft.listColor !== undefined ? ctx.draft.listColor : prevEntry.color,
          };
          setListMeta(savedKey, nextEntry);
          const nextListMeta = { ...prevMap };
          if (!nextEntry.icon && !nextEntry.color) delete nextListMeta[savedKey];
          else nextListMeta[savedKey] = nextEntry;
          const nextCfg = {
            ...(ctx.db.sidebarConfig ?? emptySidebarConfig()),
            listMeta: nextListMeta,
          };
          if (live) {
            await ctx.change("saveSidebarConfig", { config: nextCfg });
          } else {
            void ctx.save({ ...ctx.db, sidebarConfig: nextCfg });
          }
        }
      } else {
        const x = {
          ...ctx.draft,
          tags: normalizeTags(ctx.draft.tags ?? []),
          name: ctx.draft.name.trim(),
          steps: (ctx.draft.steps || [])
            .filter((s) => s.name.trim())
            .map((s) => ({ ...s, name: s.name.trim() })),
        };
        if (!validTags(x.tags)) return ctx.setError(tagError[lang]);
        if (live && items.find((y) => y.id === x.id)?.time !== x.time) {
          ctx.setError(m.cardChangedReload);
          return;
        }
        ctx.setBusy(true);
        try {
          const uploaded = [];
          for (const f of x.files) {
            if (!f.local) {
              uploaded.push(f);
              continue;
            }
            const response = await fetch("/objects", {
              method: "PUT",
              headers: { Authorization: "Bearer " + token },
              body: f.local,
            });
            if (!response.ok) throw Error(await response.text());
            uploaded.push({
              name: f.name,
              container: f.container,
              ...(await response.json()),
            });
          }
          x.files = uploaded;
          if (!(await commit(x))) return;
          if (ctx.quickId === x.id) {
            ctx.setQuick("");
            ctx.setQuickId(null);
          }
        } catch (e) {
          ctx.setError(e.message);
          return;
        } finally {
          ctx.setBusy(false);
        }
        if (
          (!items.some((y) => y.id === x.id) &&
            !ctx.calendar &&
            !ctx.organizing) ||
          !ctx.matches(x, ctx.view) ||
          ctx.searching
        )
          ctx.go(x.folder);
        ctx.setFilter(9);
        ctx.setSelectedId(x.id);
      }
      ctx.setModal("");
    } finally {
      submitting.current = false;
    }
  }

  async function moveCard(card: Card, key: string) {
    if (card.folder !== key && (await commit({ ...card, folder: key }))) {
      ctx.reveal(key);
      ctx.go(key);
      ctx.setSelectedId(card.id);
    }
  }

  async function downloadAttachment(file: Attachment) {
    try {
      const { url } = await api("download", file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
    } catch (e) {
      ctx.setError(e.message);
    }
  }

  return {
    commit,
    restoreCard,
    undo,
    attach,
    submit,
    moveCard,
    downloadAttachment,
  };
}
