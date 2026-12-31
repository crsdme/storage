import {
  tools,
  home,
  endpoint,
  connect as start,
  call,
} from "../../packages/client";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { uploadFile } from "../../packages/client/upload";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { mcpConfig } from "../mcp/config";
const script = fileURLToPath(import.meta.url);
const connect = () => start(script);
const [cmd = "open", ...args] = process.argv.slice(2);

async function main() {
  if (cmd === "mcp-config") return console.log(mcpConfig(script));
  if (cmd === "stop") {
    if (!existsSync(endpoint)) return;
    const session = JSON.parse(readFileSync(endpoint, "utf8"));
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(session.origin))
      throw Error("Invalid local endpoint");
    const res = await fetch(session.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.key },
      body: JSON.stringify({ op: "stop" }),
      signal: AbortSignal.timeout(60000),
    }).catch((e) => {
      if (e.cause?.code !== "ECONNREFUSED") throw e;
    });
    if (res && !res.ok) throw Error(await res.text());
    return;
  }
  if (cmd === "restore") {
    if (args.length !== 2)
      throw Error("Usage: storage restore backup-directory new-library");
    const { restore } = await import("../server/backup");
    console.log(
      JSON.stringify(await restore(resolve(args[0]), resolve(args[1]))),
    );
    return;
  }
  if (cmd === "check") {
    const { check } = await import("../server/backup");
    const report = await check(home, await connect());
    console.log(JSON.stringify(report));
    if (report.missing.length || report.corrupt.length) process.exitCode = 2;
    return;
  }
  if (cmd === "verify") {
    if (args.length !== 1) throw Error("Usage: storage verify backup-directory");
    const { verifyBackup } = await import("../server/backup");
    console.log(JSON.stringify(await verifyBackup(resolve(args[0]))));
    return;
  }
  if (cmd === "export-files") {
    if (args.length !== 1)
      throw Error("Usage: storage export-files target-directory");
    const session = await connect();
    const { exportFilesTree } = await import("../server/file-export");
    console.log(
      JSON.stringify(await exportFilesTree(home, resolve(args[0]), session)),
    );
    return;
  }
  if (cmd === "export") {
    if (args.length !== 1) throw Error("Usage: storage export output-file.json");
    const session = await connect();
    const { exportArchive } = await import("../server/backup");
    console.log(
      JSON.stringify(await exportArchive(home, resolve(args[0]), session)),
    );
    return;
  }
  if (cmd === "backup") {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { verify: { type: "boolean" } },
    });
    if (positionals.length !== 1)
      throw Error("Usage: storage backup new-directory [--verify]");
    const session = await connect();
    const { backup, backupAndVerify } = await import("../server/backup");
    const dest = resolve(positionals[0]);
    console.log(
      JSON.stringify(
        values.verify
          ? await backupAndVerify(home, dest, session)
          : await backup(home, dest, session),
      ),
    );
    return;
  }
  if (cmd === "schema") {
    console.log(JSON.stringify(await call(await connect(), "schema", {}), null, 2));
    return;
  }
  if (cmd === "digest") {
    const { values } = parseArgs({
      args,
      allowPositionals: false,
      options: {
        days: { type: "string" },
        "stale-days": { type: "string" },
        limit: { type: "string" },
        list: { type: "string" },
        folder: { type: "string" },
        view: { type: "string" },
        "entity-type": { type: "string" },
        json: { type: "boolean" },
      },
    });
    const folder = values.list ?? values.folder;
    const view = values.view as
      | "inbox"
      | "today"
      | "stars"
      | "tasks"
      | undefined;
    const report = await call(await connect(), "digest", {
      ...(values.days ? { days: Number(values.days) } : {}),
      ...(values["stale-days"]
        ? { staleDays: Number(values["stale-days"]) }
        : {}),
      ...(values.limit ? { limit: Number(values.limit) } : {}),
      ...(folder ? { folder } : {}),
      ...(view ? { view } : {}),
      ...(values["entity-type"] ? { entityType: values["entity-type"] } : {}),
    });
    console.log(
      values.json ? JSON.stringify(report, null, 2) : report.markdown,
    );
    return;
  }
  if (cmd === "serve") return (await import("../server/http")).serve();
  if (cmd === "mcp") return (await import("../mcp")).mcp(script);
  if (!tools.concat("open", "status", "import").includes(cmd))
    throw Error(
      'Usage: storage open | stop | status | check | import path... [--context text] [--group title] [--folder id] [--request-id uuid] | add "title" [--task] [--body text] [--due YYYY-MM-DD] [--remind YYYY-MM-DDTHH:mm] [--step text] [--folder id] [--request-id uuid] | search [query] | read id | folders | backup new-directory [--verify] | verify backup-directory | restore backup-directory new-library | export output-file.json | export-files target-directory | mcp | mcp-config',
    );
  if (cmd === "open") {
    const packaged = !!process.versions.electron;
    const exe = packaged
      ? process.execPath
      : createRequire(import.meta.url)("electron");
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    spawn(exe, packaged ? [] : [resolve(dirname(script), "..")], {
      env,
      detached: true,
      stdio: "ignore",
    }).unref();
    return;
  }
  const session = await connect();
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options:
      cmd === "import"
        ? {
            context: { type: "string" },
            group: { type: "string" },
            folder: { type: "string" },
            "request-id": { type: "string" },
            "operation-id": { type: "string" },
            model: { type: "string" },
          }
        : cmd === "add"
          ? {
              task: { type: "boolean" },
              body: { type: "string" },
              due: { type: "string" },
              remind: { type: "string" },
              step: { type: "string", multiple: true },
              folder: { type: "string" },
              "request-id": { type: "string" },
              "operation-id": { type: "string" },
              model: { type: "string" },
            }
          : {},
  });
  if (cmd === "import") {
    if (!positionals.length) throw Error("Specify one or more files");
    if (
      values.folder &&
      values.folder !== "inbox" &&
      !String(values.context ?? "").trim()
    )
      throw Error("Provide --context outside Inbox");
    const files = [];
    for (const filename of positionals)
      files.push(await uploadFile(session, filename));
    const result = await call(session, "import", {
      name: values.group || files[0].name,
      folder: values.folder,
      body: values.context,
      requestId: values["request-id"],
      operationId: values["operation-id"],
      model: values.model,
      files,
    });
    console.log(JSON.stringify({ ...result, files: files.length }));
    return;
  }
  if (
    positionals.length > 1 ||
    (["read", "add"].includes(cmd) && !positionals[0])
  )
    throw Error("Use one quoted title, query or ID.");
  if (values.remind) {
    const { z } = await import("zod");
    if (
      !z.iso.datetime({ local: true, offset: true }).safeParse(values.remind)
        .success
    )
      throw Error(
        "Expected --remind YYYY-MM-DDTHH:mm or ISO datetime with offset",
      );
  }
  const arg =
    cmd === "add"
      ? {
          name: positionals[0],
          body: values.body,
          due: values.due,
          steps: values.step,
          remind: values.remind
            ? new Date(String(values.remind)).toISOString()
            : undefined,
          folder: values.folder,
          kind: values.task ? "task" : "note",
          requestId: values["request-id"],
          operationId: values["operation-id"],
          model: values.model,
        }
      : cmd === "read"
        ? { id: positionals[0] }
        : { query: positionals[0] };
  console.log(
    JSON.stringify(await call(session, cmd === "status" ? "ping" : cmd, arg)),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
