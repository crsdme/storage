import { useEffect, useState } from "react";
import type { Card, Language, Snapshot } from "../../../packages/contracts";
import type { RemoteSnapshot } from "../../../packages/contracts/rpc";
import { api, live, writeDemoSnapshot } from "../lib/api";

export type { RemoteSnapshot };

export function useLibrarySync(
  initial: Snapshot,
  lang: Language,
  saveErrorText: string,
  onError: (message: string) => void,
) {
  const [db, setDb] = useState(initial);
  const [indexRev, setIndexRev] = useState(initial.indexRev ?? 0);
  const [inboxInfo, setInboxInfo] = useState(initial.inbox);
  const [deliveryError, setDeliveryError] = useState(initial.notificationError);

  const applyRemote = (data: RemoteSnapshot) => {
    if (data.indexRev !== undefined)
      setIndexRev((current) => Math.max(current, data.indexRev ?? 0));
    if ("notificationError" in data) setDeliveryError(data.notificationError);
    if (data.inbox) {
      const nextInbox = data.inbox;
      setInboxInfo((prev) =>
        prev &&
        prev.path === nextInbox.path &&
        prev.custom === nextInbox.custom &&
        prev.error === nextInbox.error
          ? prev
          : nextInbox,
      );
    }
    setDb((prev) => {
      if ((data.fileLayout?.version ?? 0) > (prev.fileLayout?.version ?? 0))
        prev = { ...prev, fileLayout: data.fileLayout };
      if ((data.boardLayout?.version ?? 0) > (prev.boardLayout?.version ?? 0))
        prev = { ...prev, boardLayout: data.boardLayout };
      if (data.agentAccess !== undefined)
        prev = { ...prev, agentAccess: data.agentAccess };
      if (data.pendingProposals !== undefined)
        prev = { ...prev, pendingProposals: data.pendingProposals };
      if (data.folderOrder !== undefined)
        prev = { ...prev, folderOrder: data.folderOrder };
      if (data.cardOrder !== undefined)
        prev = { ...prev, cardOrder: data.cardOrder };
      if (data.focus !== undefined) prev = { ...prev, focus: data.focus };
      if (data.schema !== undefined) prev = { ...prev, schema: data.schema };
      if (data.listViews !== undefined) prev = { ...prev, listViews: data.listViews };
      if (data.sidebarConfig !== undefined) prev = { ...prev, sidebarConfig: data.sidebarConfig };
      if (!data.items || (data.rev ?? 0) <= (prev.rev ?? 0)) return prev;
      if ((data.fileLayout?.version ?? 0) < (prev.fileLayout?.version ?? 0))
        data = { ...data, fileLayout: prev.fileLayout };
      if ((data.boardLayout?.version ?? 0) < (prev.boardLayout?.version ?? 0))
        data = { ...data, boardLayout: prev.boardLayout };
      if (data.agentAccess === undefined && prev.agentAccess)
        data = { ...data, agentAccess: prev.agentAccess };
      if (data.pendingProposals === undefined && prev.pendingProposals !== undefined)
        data = { ...data, pendingProposals: prev.pendingProposals };
      if (data.folderOrder === undefined && prev.folderOrder)
        data = { ...data, folderOrder: prev.folderOrder };
      if (data.cardOrder === undefined && prev.cardOrder)
        data = { ...data, cardOrder: prev.cardOrder };
      if (data.focus === undefined && prev.focus)
        data = { ...data, focus: prev.focus };
      if (data.schema === undefined && prev.schema)
        data = { ...data, schema: prev.schema };
      if (data.listViews === undefined && prev.listViews)
        data = { ...data, listViews: prev.listViews };
      if (data.sidebarConfig === undefined && prev.sidebarConfig)
        data = { ...data, sidebarConfig: prev.sidebarConfig };
      if (!data.changedIds) return data;
      if (data.base === undefined || data.base > (prev.rev ?? 0)) return prev;
      const replaced = new Set<Card["id"]>(data.changedIds);
      return {
        ...data,
        items: [
          ...data.items,
          ...prev.items.filter((item) => !replaced.has(item.id)),
        ],
      };
    });
  };

  useEffect(() => {
    if (!live) return;
    let pending = false;
    let lastSync = Date.now();
    const refresh = async () => {
      if (pending) return;
      pending = true;
      lastSync = Date.now();
      try {
        applyRemote(
          await api("sync", {
            rev: db.rev,
            boardVersion: db.boardLayout?.version,
            fileVersion: db.fileLayout?.version,
            delta: true,
          }),
        );
      } catch {
        onError(
          lang === "en"
            ? "Disconnected. Reopen Storage."
            : "Нет связи. Откройте Storage заново.",
        );
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(() => {
      if (document.hidden && Date.now() - lastSync < 15000) return;
      void refresh();
    }, 1500);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [db.rev, db.boardLayout?.version, db.fileLayout?.version, lang]);

  async function change(op: string, arg: object = {}) {
    try {
      const next = await api(op, { ...arg, rev: db.rev, delta: true });
      applyRemote(next);
      return true;
    } catch (e) {
      onError(e.message);
      return false;
    }
  }

  function save(next: Snapshot, waitForCommit = false) {
    if (!waitForCommit) setDb(next);
    return writeDemoSnapshot(
      next,
      () => {
        if (waitForCommit) setDb(next);
      },
      () => onError(saveErrorText),
    );
  }

  return {
    db,
    indexRev,
    inboxInfo,
    deliveryError,
    applyRemote,
    change,
    save,
  };
}
