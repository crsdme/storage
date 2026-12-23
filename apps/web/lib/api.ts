import type { Card, Snapshot } from "../../../packages/contracts";
import type { ApiArg, ApiOp, ApiResult } from "../../../packages/contracts/rpc";

export const live = location.protocol === "http:";
export const token = window.storageDesktop
  ? "desktop"
  : location.hash.slice(1) || sessionStorage.token || "";
export const previewToken = live ? token : undefined;

export const uid = () => crypto.randomUUID();

export const emptyDraft = (): Card & { parent?: string } => ({
  id: crypto.randomUUID(),
  name: "",
  type: 32,
  body: "",
  author: "You",
  folder: "inbox",
  files: [],
  due: "",
  parent: "",
});

export async function api<K extends ApiOp>(
  op: K,
  arg?: ApiArg<K>,
): Promise<ApiResult<K>>;
export async function api(op: string, arg?: unknown): Promise<any>;
export async function api(op: string, arg: unknown = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: JSON.stringify({ op, arg }),
  });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}

let demoDb: IDBDatabase | null = null;

export function openDemoDb(
  onReady: (saved: Snapshot | undefined) => void,
  onError: () => void,
) {
  const req = indexedDB.open("storage-demo-v1", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("demo");
  req.onerror = onError;
  req.onsuccess = () => {
    demoDb = req.result;
    const r = demoDb.transaction("demo").objectStore("demo").get("data");
    r.onsuccess = () => onReady(r.result);
  };
}

export function writeDemoSnapshot(
  next: Snapshot,
  onSuccess: () => void,
  onAbort: () => void,
) {
  const tx = demoDb!.transaction("demo", "readwrite");
  tx.objectStore("demo").put(next, "data");
  return new Promise<boolean>((resolve) => {
    tx.oncomplete = () => {
      onSuccess();
      resolve(true);
    };
    tx.onabort = () => {
      onAbort();
      resolve(false);
    };
  });
}
