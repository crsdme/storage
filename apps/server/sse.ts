import type { ServerResponse } from "node:http";

export const READ_ONLY_OPS = new Set([
  "sync",
  "ping",
  "search",
  "searchCards",
  "findFiles",
  "fileFolders",
  "digest",
  "schema",
  "getSchema",
  "operation",
  "versions",
  "previous",
  "trash",
  "fileTrash",
  "proposals",
  "decisions",
  "backup",
  "download",
  "exportFile",
  "openInbox",
]);

export function createEventBus() {
  const clients = new Set<ServerResponse>();

  const heartbeat = setInterval(() => {
    for (const res of clients) {
      try {
        res.write(": ping\n\n");
      } catch {
        clients.delete(res);
      }
    }
  }, 25000);
  heartbeat.unref();

  function attach(res: ServerResponse) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.write(": connected\n\n");
    clients.add(res);
    res.on("close", () => {
      clients.delete(res);
    });
  }

  function broadcast(event: string, data: unknown) {
    if (!clients.size) return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) {
      try {
        res.write(payload);
      } catch {
        clients.delete(res);
      }
    }
  }

  function closeAll() {
    clearInterval(heartbeat);
    for (const res of clients) {
      try {
        res.end();
      } catch {}
    }
    clients.clear();
  }

  return { attach, broadcast, closeAll, count: () => clients.size };
}
