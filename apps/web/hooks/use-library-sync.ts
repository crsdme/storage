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
    if (data.inbox) setInboxInfo(data.inbox);
    setDb((prev) => {
      if ((data.fileLayout?.version ?? 0) > (prev.fileLayout?.version ?? 0))
        prev = { ...prev, fileLayout: data.fileLayout };
      if ((data.boardLayout?.version ?? 0) > (prev.boardLayout?.version ?? 0))
        prev = { ...prev, boardLayout: data.boardLayout };
      if (!data.items || (data.rev ?? 0) <= (prev.rev ?? 0)) return prev;
      if ((data.fileLayout?.version ?? 0) < (prev.fileLayout?.version ?? 0))
        data = { ...data, fileLayout: prev.fileLayout };
      if ((data.boardLayout?.version ?? 0) < (prev.boardLayout?.version ?? 0))
        data = { ...data, boardLayout: prev.boardLayout };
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
    const refresh = async () => {
      if (pending) return;
      pending = true;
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
    const timer = setInterval(refresh, 1500);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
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
