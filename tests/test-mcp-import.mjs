import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import sharp from "sharp";

const root = mkdtempSync(join(tmpdir(), "Storage-import-"));
const cwd = join(root, "Проект 420");
mkdirSync(cwd);
const env = {
  ...process.env,
  LOCALAPPDATA: root,
  STORAGE_HOME: join(cwd, "library"),
};
delete env.STORAGE_WORKSPACE;
const script = resolve("core/storage.mjs");
const client = new Client({ name: "photo-import", version: "1" });
async function invoke(name, args) {
  const result = await client.callTool({
    name: "storage_" + name,
    arguments: args,
  });
  assert.ok(!result.isError, result.content[0].text);
  return JSON.parse(result.content[0].text);
}
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [script, "mcp"],
      cwd,
      env,
    }),
  );
  assert.ok(
    (await client.listTools()).tools.some((t) => t.name === "storage_import"),
  );
  const operationId = randomUUID();
  for (let i = 0; i < 10; i++) {
    const name = `фото ${i}.png`;
    const source = join(cwd, name);
    await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: { r: i, g: 50, b: 100 },
      },
    })
      .png()
      .toFile(source);
    const original = readFileSync(source);
    const args = {
      path: i % 2 ? source : name,
      name: `Каталог 420 кадр ${i}`,
      body: "Синий фон",
      operationId,
      requestId: randomUUID(),
    };
    const result = await invoke("import", args);
    assert.deepEqual(result.files, [name]);
    assert.deepEqual(await invoke("import", args), result);
    const card = await invoke("read", { id: result.id });
    assert.equal(card.body, args.body);
    assert.equal(card.name, args.name);
    const [file] = await invoke("find_files", { query: args.name });
    assert.equal(file.id, result.id);
    const copy = await invoke("export", { id: file.id, name, hash: file.hash });
    assert.deepEqual(readFileSync(copy.path), original);
    assert.deepEqual(readFileSync(source), original);
  }
  const outside = join(root, "outside");
  mkdirSync(outside);
  symlinkSync(outside, join(cwd, "link"), "junction");
  for (const dir of [outside, env.STORAGE_HOME]) {
    await sharp(join(cwd, "фото 0.png")).toFile(join(dir, "test.png"));
  }
  for (const path of [
    "../outside/test.png",
    "link/test.png",
    "library/test.png",
    ".",
  ]) {
    const result = await client.callTool({
      name: "storage_import",
      arguments: { path, name: "Denied" },
    });
    assert.ok(result.isError);
    assert.match(result.content[0].text, /inside/);
  }
  assert.equal((await invoke("find_files", { limit: 50 })).length, 10);
  const photos = join(cwd, "420");
  mkdirSync(photos);
  for (let i = 0; i < 54; i++) {
    const photo = join(photos, i + ".png");
    copyFileSync(join(cwd, "фото " + (i % 10) + ".png"), photo);
    utimesSync(photo, 1700000000 + i, 1700000000 + i);
  }
  mkdirSync(join(photos, "nested"));
  copyFileSync(join(photos, "0.png"), join(photos, "nested", "nested.png"));
  copyFileSync(join(photos, "0.png"), join(photos, "skip.txt"));
  const batch = { directory: "420", destination: "Студия/Зима" };
  const start = performance.now();
  const receipt = await invoke("import_batch", batch);
  console.log(
    "54 PNG:",
    Math.round(performance.now() - start),
    "ms,",
    JSON.stringify(batch).length,
    "input chars,",
    JSON.stringify(receipt).length,
    "output chars",
  );
  assert.deepEqual(receipt, {
    total: 54,
    imported: 54,
    skipped: 0,
    failed: [],
  });
  assert.deepEqual(await invoke("import_batch", batch), {
    total: 54,
    imported: 0,
    skipped: 54,
    failed: [],
  });
  const folder = await invoke("file_folders", {
    path: "студия/Зима",
    create: true,
  });
  assert.equal(folder.created, 0);
  assert.equal((await invoke("file_folders", {})).children[0].name, "Студия");
  assert.equal(
    (await invoke("file_folders", { path: "Студия" })).children[0].id,
    folder.id,
  );
  assert.equal(
    (await invoke("file_folders", { path: "Студия/Лето", create: true }))
      .created,
    1,
  );
  assert.equal((await invoke("folders", {})).length, 0);
  const rows = [];
  do {
    rows.push(
      ...(await invoke("find_files", {
        container: folder.id,
        offset: rows.length,
        limit: 50,
      })),
    );
  } while (rows.at(-1)?.nextOffset);
  assert.equal(rows.length, 54);
  assert.equal(new Set(rows.map((row) => row.name)).size, 54);
  assert.equal((await invoke("read", { id: rows[0].id })).body, "");
  await invoke("import_batch", {
    ...batch,
    latest: 1,
    destination: "Студия/Лето",
  });
  const summer = await invoke("file_folders", { path: "Студия/Лето" });
  assert.equal(
    (await invoke("find_files", { container: summer.id }))[0].name,
    "53.png",
  );
  const partial = await invoke("import_batch", {
    files: [
      "link/test.png",
      "library/test.png",
      { path: "420/0.png", name: "Подпись" },
    ],
  });
  assert.deepEqual(partial.failed, [0, 1]);
  assert.equal(partial.imported, 1);
  for (const directory of ["link", "library", "../outside"]) {
    assert.ok(
      (
        await client.callTool({
          name: "storage_import_batch",
          arguments: { directory },
        })
      ).isError,
    );
  }
  assert.ok(
    (
      await client.callTool({
        name: "storage_file_folders",
        arguments: { path: "Bad/../name", create: true },
      })
    ).isError,
  );
  assert.equal((await invoke("file_folders", {})).children.length, 1);
  await invoke("import", { path: "420/1.png", destination: "Студия/Лето" });
  assert.equal(
    (await invoke("find_files", { container: summer.id })).length,
    2,
  );
  console.log(
    "MCP import passed: ten PNGs, captions, retries, byte checks and path restrictions",
  );
} finally {
  await client.close();
  execFileSync(process.execPath, [script, "stop"], { env });
  rmSync(root, { recursive: true, force: true, maxRetries: 10 });
}
