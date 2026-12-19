import { library } from "../dist/library.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
for (const count of [1000, 10000]) {
  const dir = await mkdtemp(join(tmpdir(), "storage-bench-"));
  let lib = await library(dir);
  try {
    const data = await lib.exportData();
    for (let i = 0; i < count; i++) {
      const id = randomUUID(),
        name = "Sample " + i,
        body = "Описание задачи. ".repeat(12);
      data.cards.push({
        id,
        data: {
          id,
          name,
          folder: "inbox",
          body,
          type: 32,
          time: i,
          files: [],
          steps: [],
          due: "",
          remind: "",
          author: "CLI",
        },
        txt: (name + " " + body).toLowerCase(),
      });
    }
    await lib.restoreData(data);
    await lib.close();
    const start = performance.now();
    lib = await library(dir);
    const openMs = Math.round(performance.now() - start);
    const measure = async (op, args) => {
      const t = performance.now();
      const response = await lib.run(op, args);
      const bytes = Buffer.byteLength(JSON.stringify(response));
      return { ms: Math.round(performance.now() - t), bytes, response };
    };
    const full = await measure("sync", {});
    assert.equal(full.response.items.length, count);
    const search = await measure("search", { query: "sample 999", limit: 5 });
    assert.ok(search.response.length);
    const item = full.response.items[0];
    const edit = await measure("put", {
      item: { ...item, name: "Edited" },
      rev: full.response.rev,
      delta: true,
    });
    const delta = await measure("sync", {
      rev: full.response.rev,
      delta: true,
    });
    assert.deepEqual(delta.response.changedIds, [item.id]);
    const after = await measure("sync", {});
    assert.equal(after.response.items.length, count);
    assert.deepEqual(
      (await lib.run("sync", { rev: 0, delta: true })).changedIds,
      [item.id],
    );
    console.log(
      JSON.stringify({
        count,
        openMs,
        initialSyncMs: full.ms,
        searchMs: search.ms,
        editMs: edit.ms,
        fullBytes: after.bytes,
        deltaBytes: delta.bytes,
        deltaMs: delta.ms,
        rssMiB: Math.round(process.memoryUsage().rss / 1048576),
      }),
    );
  } finally {
    await lib.close();
    await rm(dir, { recursive: true, maxRetries: 3 });
  }
}
