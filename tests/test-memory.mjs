import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { library } from "../dist/library.mjs";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir, cleanup } = withTempHome("storage-memory-");
let lib;
try {
  lib = await library(dir);

  // 1. Concurrent preview generation deduplicates, disables sharp native cache, and leaves no staging files.
  const images = await Promise.all(
    [0, 1, 2, 3].map((i) =>
      sharp({
        create: {
          width: 800,
          height: 600,
          channels: 3,
          background: { r: 40 + i * 40, g: 120, b: 200 },
        },
      })
        .jpeg()
        .toBuffer(),
    ),
  );
  const stored = await Promise.all(
    images.map((buf) => lib.store.put([buf], buf.length)),
  );
  const paths = await Promise.all([
    lib.store.previewPath(stored[0].hash, false),
    lib.store.previewPath(stored[0].hash, false),
    lib.store.previewPath(stored[1].hash, false),
    lib.store.previewPath(stored[2].hash, true),
    lib.store.previewPath(stored[3].hash, false),
  ]);
  assert.equal(paths[0], paths[1]);
  for (const p of paths) {
    assert.ok(statSync(p).size > 0);
  }
  assert.equal(readdirSync(join(dir, "staging")).length, 0);

  const cache = sharp.cache();
  assert.equal(cache.memory.max, 0);
  assert.equal(cache.files.max, 0);
  assert.equal(cache.items.max, 0);
  assert.equal(sharp.concurrency(), 1);

  // 2. Chunked restoreData handles > 500 cards accurately.
  const archive = await lib.exportData();
  const totalCards = 620;
  for (let i = 0; i < totalCards; i++) {
    const id = randomUUID();
    const name = `Card ${i}`;
    archive.cards.push({
      id,
      data: {
        id,
        name,
        folder: "inbox",
        body: "Memory test body",
        type: 32,
        time: i,
        files: [],
        steps: [],
        due: "",
        remind: "",
        author: "CLI",
      },
      txt: `${name} memory test body`.toLowerCase(),
    });
  }
  await lib.close();
  lib = undefined;

  const restored = withTempHome("storage-memory-restore-");
  let lib2;
  try {
    lib2 = await library(restored.dir);
    await lib2.restoreData(archive);
    const snap = await lib2.run("sync", {});
    assert.equal(snap.items.length, totalCards);
  } finally {
    await lib2?.close();
    restored.cleanup();
  }
} finally {
  await lib?.close();
  cleanup();
}
