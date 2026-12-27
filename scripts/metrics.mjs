import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron } from "playwright-core";
import electron from "electron";
import { library } from "../dist/library.mjs";

async function seedLibrary(dir, count, needleName) {
  const lib = await library(dir);
  try {
    const data = await lib.exportData();
    for (let i = 0; i < count; i++) {
      const id = randomUUID();
      const name = i === count - 1 ? needleName : `Sample ${i}`;
      const body = "Описание задачи для замера производительности. ".repeat(6);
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
        txt: `${name} ${body}`.toLowerCase(),
      });
    }
    await lib.restoreData(data);
  } finally {
    await lib.close();
  }
}

async function measureServer(count) {
  const dir = mkdtempSync(join(tmpdir(), "storage-metrics-srv-"));
  const needle = `Metrics needle ${count - 1}`;
  let lib;
  try {
    await seedLibrary(dir, count, needle);
    const tOpen = performance.now();
    lib = await library(dir);
    const openMs = Math.round(performance.now() - tOpen);

    const tSync = performance.now();
    const snap = await lib.run("sync", {});
    const initialSyncMs = Math.round(performance.now() - tSync);
    assert.equal(snap.items.length, count);

    const tSearch = performance.now();
    const hits = await lib.run("search", { query: needle, limit: 5 });
    const searchMs = Math.round(performance.now() - tSearch);
    assert.ok(hits.some((h) => h.name === needle));

    const item = snap.items[0];
    const tEdit = performance.now();
    await lib.run("put", {
      item: { ...item, name: "Edited" },
      rev: snap.rev,
      delta: true,
    });
    const editMs = Math.round(performance.now() - tEdit);

    const tDelta = performance.now();
    const delta = await lib.run("sync", { rev: snap.rev, delta: true });
    const deltaMs = Math.round(performance.now() - tDelta);
    assert.deepEqual(delta.changedIds, [item.id]);

    return {
      count,
      openMs,
      initialSyncMs,
      searchMs,
      editMs,
      deltaMs,
      rssMiB: Math.round(process.memoryUsage().rss / 1048576),
    };
  } finally {
    await lib?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function snapshotAppMemory(app) {
  const rows = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({
      type: m.type,
      workingSetMB: +(m.memory.workingSetSize / 1024).toFixed(1),
      privateMB: m.memory.privateBytes
        ? +(m.memory.privateBytes / 1024).toFixed(1)
        : 0,
    })),
  );
  return {
    totalWorkingSetMB: +rows
      .reduce((sum, r) => sum + r.workingSetMB, 0)
      .toFixed(1),
    totalPrivateMB: +rows.reduce((sum, r) => sum + r.privateMB, 0).toFixed(1),
    processes: rows,
  };
}

async function measureDesktop(cardCount = 1000) {
  const sandbox = mkdtempSync(join(tmpdir(), "storage-metrics-ui-"));
  const home = join(sandbox, "library");
  const needle = `Metrics needle ${cardCount - 1}`;
  await seedLibrary(home, cardCount, needle);

  const env = {
    ...process.env,
    STORAGE_HOME: home,
    APPDATA: sandbox,
    STORAGE_IDLE_MS: "60000",
    STORAGE_HEADLESS: process.env.STORAGE_HEADLESS ?? "1",
  };
  delete env.ELECTRON_RUN_AS_NODE;

  const tStart = performance.now();
  const app = await _electron.launch({
    executablePath: electron,
    args: ["."],
    env,
    timeout: 25000,
  });
  try {
    const page = await app.firstWindow({ timeout: 20000 });
    page.setDefaultTimeout(10000);
    await page.locator("nav").waitFor();
    await page.getByText(needle).waitFor();
    const startupMs = Math.round(performance.now() - tStart);

    // Measure interactive UI search latency.
    const searchBox = page.getByPlaceholder("Search", { exact: true });
    await searchBox.waitFor();
    const tSearch = performance.now();
    await searchBox.fill("Sample 42");
    await page.getByText("Sample 42", { exact: true }).first().waitFor();
    const uiSearchMs = Math.round(performance.now() - tSearch);
    await searchBox.fill("");
    await sleep(400);

    // Measure DOM mutation rate while idle (4s covers multiple 1.5s sync ticks).
    const idle = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let mutations = 0;
          const observer = new MutationObserver((list) => {
            mutations += list.length;
          });
          observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          });
          setTimeout(() => {
            observer.disconnect();
            resolve({ mutations, durationMs: 4000 });
          }, 4000);
        }),
    );

    const memoryAfterStartup = await snapshotAppMemory(app);

    // Hide to tray and measure background DOM mutations + memory.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.hide();
    });
    const tray = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let mutations = 0;
          const observer = new MutationObserver((list) => {
            mutations += list.length;
          });
          observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          });
          setTimeout(() => {
            observer.disconnect();
            resolve({ mutations, durationMs: 3000 });
          }, 3000);
        }),
    );
    const memoryInTray = await snapshotAppMemory(app);

    await app.evaluate(({ app }) => app.quit());
    await sleep(1000);
    return {
      cardCount,
      startupMs,
      uiSearchMs,
      idleMutationsPerSec: +(idle.mutations / (idle.durationMs / 1000)).toFixed(
        2,
      ),
      trayMutationsPerSec: +(tray.mutations / (tray.durationMs / 1000)).toFixed(
        2,
      ),
      memoryAfterStartup,
      memoryInTray,
    };
  } finally {
    await app.close().catch(() => {});
    rmSync(sandbox, { recursive: true, force: true });
  }
}

const server = [await measureServer(1000), await measureServer(10000)];
const desktop = await measureDesktop(1000);
console.log(JSON.stringify({ server, desktop }, null, 2));
