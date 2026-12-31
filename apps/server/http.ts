import { home, endpoint, tools } from "../../packages/client";
import type { Archive } from "../../packages/contracts";
import { randomUUID, createHash } from "node:crypto";
import { createServer } from "node:http";
import { createServer as lockServer, type AddressInfo } from "node:net";
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync, createReadStream } from "node:fs";
import { unlink, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { createEventBus, READ_ONLY_OPS } from "./sse";
export async function serve() {
  const lock = lockServer((socket) => socket.destroy());
  lock.on("error", (e: NodeJS.ErrnoException) => {
    if (e.code === "EADDRINUSE") process.exit(0);
    throw e;
  });
  lock.listen(
    "\\\\.\\pipe\\storage-" +
      createHash("sha256").update(home.toLowerCase()).digest("hex"),
  );
  await new Promise((ok) => lock.once("listening", ok));
  const lib = await (await import("./library")).library(home);
  const { inbox: watchInbox } = await import("./inbox");
  const { scheduler } = await import("./reminders");
  const downloads = new Map<
    string,
    { until: number; name: string; hash: string }
  >();
  const events = createEventBus();
  const notifyInbox = () => events.broadcast("change", { op: "inbox", rev: null });
  let inbox = await watchInbox(home, lib, notifyInbox);
  let reminders = scheduler(lib);
  reminders.tick();
  const key = randomUUID(),
    agentKey = randomUUID();
  let last = Date.now(),
    origin: string;
  let transfers = 0,
    requests = 0;
  const indexFile = new URL("./web/index.html", import.meta.url);
  const hashes = Array.from(
    readFileSync(indexFile, "utf8").matchAll(
      /<script\b[^>]*>([\s\S]*?)<\/script>/gi,
    ),
    (m) =>
      "'sha256-" +
      createHash("sha256")
        .update(m[1].replace(/\r\n?/g, "\n"))
        .digest("base64") +
      "'",
  ).join(" ");
  const server = createServer(async (req, res) => {
    if (stopping || transferring)
      return res.writeHead(503).end("Storage is busy / Хранилище занято");
    let counted = true;
    requests++;
    try {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; img-src data: blob:; media-src blob:; frame-src blob:; object-src blob:; font-src data:; script-src " +
          hashes +
          "; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      );
      if (
        "http://" + req.headers.host !== origin ||
        (req.headers.origin && req.headers.origin !== origin)
      )
        return res.writeHead(403).end();
      if (req.method === "GET" && req.url === "/") {
        const { size } = await stat(indexFile);
        res.writeHead(200, {
          "Content-Type": "text/html;charset=utf-8",
          "Content-Length": size,
        });
        return await pipeline(createReadStream(indexFile), res);
      }
      const agent = req.headers.authorization === "Bearer " + agentKey;
      const ui = req.headers.authorization === "Bearer " + key;
      if (ui && req.method === "GET" && req.url === "/events") {
        counted = false;
        requests--;
        events.attach(res);
        return;
      }
      try {
        if (req.method === "GET" && req.url && downloads.has(req.url)) {
          const ticket = downloads.get(req.url)!;
          downloads.delete(req.url);
          if (ticket.until < Date.now()) return res.writeHead(410).end();
          const src = lib.store.path(ticket.hash);
          const { size } = await stat(src);
          res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Content-Length": size,
            "Content-Disposition":
              "attachment; filename*=UTF-8''" +
              encodeURIComponent(ticket.name).replaceAll("'", "%27"),
          });
          return await pipeline(createReadStream(src), res);
        }
        if ((ui || agent) && req.method === "PUT" && req.url === "/objects") {
          transfers++;
          try {
            const file = await lib.store.put(
              req,
              Number(req.headers["content-length"]),
            );
            return res.end(JSON.stringify(file));
          } finally {
            last = Date.now();
            transfers--;
          }
        }
        if (ui && req.method === "GET" && req.url?.startsWith("/objects/")) {
          const hash = req.url.slice("/objects/".length);
          const src = lib.store.path(hash);
          const { size } = await stat(src);
          res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Content-Length": size,
            "X-Content-Type-Options": "nosniff",
          });
          return await pipeline(createReadStream(src), res);
        }
        if (ui && req.method === "GET" && req.url?.startsWith("/preview/")) {
          const path = req.url.slice("/preview/".length);
          const gallery = path.startsWith("gallery/");
          const dest = await lib.store.previewPath(
            gallery ? path.slice("gallery/".length) : path,
            gallery,
          );
          const { size } = await stat(dest);
          res.writeHead(200, {
            "Content-Type": "image/webp",
            "Content-Length": size,
          });
          return await pipeline(createReadStream(dest), res);
        }
      } catch (e) {
        if (!res.headersSent) res.writeHead(400).end(e.message);
        return;
      }
      if (
        req.method !== "POST" ||
        req.url !== "/api" ||
        (!agent && req.headers.authorization !== "Bearer " + key)
      )
        return res.writeHead(403).end();
      try {
        last = Date.now();
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 40 * 1024 * 1024) throw Error("Request exceeds 40 MB");
          chunks.push(chunk);
        }
        const { op, arg, actor } = JSON.parse(Buffer.concat(chunks).toString());
        if (ui && (op === "stop" || op === "transferLibrary")) {
          if (transfers) throw Error("Import in progress");
          if (requests > 1)
            throw Error(
              "Storage busy. Retry after the current operation finishes.",
            );
          if (op === "transferLibrary") {
            transferring = true;
            await Promise.all([inbox.stop(), reminders.stop()]);
            try {
              const { copyLibrary } = await import("./backup");
              await copyLibrary(
                home,
                arg.dest,
                (await lib.exportData()) as Archive,
              );
            } catch (error) {
              inbox = await watchInbox(home, lib, notifyInbox);
              reminders = scheduler(lib);
              transferring = false;
              throw error;
            }
          }
          await stop();
          res.end("{}");
          return;
        }
        if (ui && op === "backup")
          return res.end(JSON.stringify(await lib.exportData()));
        if (ui && op === "openInbox") {
          spawn("explorer.exe", [inbox.path], {
            detached: true,
            stdio: "ignore",
          }).unref();
          return res.end("{}");
        }
        if (ui && op === "setInboxDir") {
          const nextPath =
            arg?.path === null || arg?.path === undefined
              ? null
              : String(arg.path);
          return res.end(
            JSON.stringify({ inbox: await inbox.setPath(nextPath) }),
          );
        }
        if ((ui && op === "download") || (agent && op === "exportFile")) {
          const file = agent
            ? await lib.run(
                "exportFile",
                arg,
                actor === "MCP" ? "MCP" : "CLI",
              )
            : arg;
          lib.store.path(file.hash);
          const url = "/download/" + randomUUID();
          downloads.set(url, {
            hash: file.hash,
            name: String(file.name),
            until: Date.now() + 30000,
          });
          setTimeout(() => downloads.delete(url), 30000).unref();
          return res.end(JSON.stringify({ url }));
        }
        if (
          !(
            agent
              ? tools.concat(
                  "ping",
                  "import",
                  "attach",
                  "findFiles",
                  "fileFolders",
                  "digest",
                  "schema",
                  "updateProps",
                )
              : [
                  "sync",
                  "put",
                  "remove",
                  "trash",
                  "fileTrash",
                  "restoreCard",
                  "restoreFile",
                  "folder",
                  "updateFolder",
                  "deleteFolder",
                  "moveCards",
                  "removeCards",
                  "moveFiles",
                  "trashFiles",
                  "undo",
                  "language",
                  "previous",
                  "operation",
                  "versions",
                  "undoOperation",
                  "preference",
                  "boardLayout",
                  "fileLayout",
                  "getSchema",
                  "schema",
                  "saveSchema",
                  "updateProps",
                  "saveListViews",
                  "saveSidebarConfig",
                  "saveTheme",
                  "focusConfig",
                  "focusSession",
                  "agentAccess",
                  "proposals",
                  "decisions",
                  "approveProposal",
                  "rejectProposal",
                  "folderOrder",
                  "cardOrder",
                  "searches",
                  "shortcuts",
                  "search",
                  "searchCards",
                  "digest",
                ]
          ).includes(op)
        )
          throw Error("Access denied");
        const result: Record<string, unknown> =
          op === "ping"
            ? {
                home,
                inbox: inbox.status(),
                version: 7,
                batchImport: true,
                notificationError: reminders.status(),
              }
            : await lib.run(
                op,
                arg,
                agent ? (actor === "MCP" ? "MCP" : "CLI") : "You",
              );
        if (op === "sync") {
          result.inbox = inbox.status();
          result.notificationError = reminders.status();
        } else if (!READ_ONLY_OPS.has(op)) {
          events.broadcast("change", { op, rev: result.rev ?? null });
        }
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(result));
      } catch (e) {
        res.writeHead(400).end(e.message);
      }
    } finally {
      if (counted) requests--;
      last = Date.now();
    }
  });
  server.listen(0, "127.0.0.1", () => {
    origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    writeFileSync(endpoint, JSON.stringify({ origin, key, agentKey }));
  });
  let stopping = false,
    transferring = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    events.closeAll();
    // The stop request itself stays open until the library has been released.
    server.close();
    await Promise.all([inbox.stop(), reminders.stop()]);
    await lib.close();
    await unlink(endpoint);
    await new Promise<void>((resolve, reject) =>
      lock.close((err) => (err ? reject(err) : resolve())),
    );
  }
  const timer = setInterval(async () => {
    if (
      !stopping &&
      !requests &&
      !lib.indexing() &&
      Date.now() - last > Number(process.env.STORAGE_IDLE_MS || 900000)
    )
      if (
        !(await lib.hasReminders()) &&
        !lib.indexing() &&
        !requests &&
        !stopping &&
        Date.now() - last > Number(process.env.STORAGE_IDLE_MS || 900000)
      )
        await stop();
  }, 2000);
}
