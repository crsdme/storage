import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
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
  console.log(
    "MCP import passed: ten PNGs, captions, retries, byte checks and path restrictions",
  );
} finally {
  await client.close();
  execFileSync(process.execPath, [script, "stop"], { env });
  rmSync(root, { recursive: true, force: true, maxRetries: 10 });
}
