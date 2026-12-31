import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname } from "node:path";

const failedCache = "node_modules/.cache/storage-failed-tests.json";

// Longest tests first so they don't leave a tail at the end of the run.
const suite = [
  "tests/test-local.mjs",
  "tests/test-desktop.mjs",
  "tests/test-workspace-stability.mjs",
  "tests/test-location.mjs",
  "tests/test-integrity.mjs",
  "tests/test-updates.mjs",
  "tests/test-mcp-import.mjs",
  "tests/test-mcp-attach-and-gallery.mjs",
  "tests/test-gallery-copy.mjs",
  "tests/test-backup.mjs",
  "tests/test-auto-backup.mjs",
  "tests/test-file-export.mjs",
  "tests/test-file-view.mjs",
  "tests/test-file-trash.mjs",
  "tests/test-agent-access.mjs",
  "tests/test-digest.mjs",
  "tests/test-schema.mjs",
  "tests/test-schema-mcp.mjs",
  "tests/test-list-views.mjs",
  "tests/test-sidebar.mjs",
  "tests/test-theme-persist.mjs",
  "tests/test-order-and-badges.mjs",
  "tests/test-checkboxes-alerts.mjs",
  "tests/test-focus-timer.mjs",
  "tests/test-perf-lists.mjs",
  "tests/test-memory.mjs",
  "tests/test-objects.mjs",
  "tests/test.mjs",
  "tests/test-resilience.mjs",
];

const args = process.argv.slice(2);
const verbose = args.includes("--verbose") || args.includes("--metrics");
const files = args.filter((a) => !a.startsWith("--"));
const queue = [...(files.length ? files : suite)];
const requested = Number(process.env.STORAGE_TEST_JOBS);
const concurrency = Math.min(
  queue.length,
  Number.isInteger(requested) && requested > 0
    ? requested
    : Math.min(4, Math.max(2, availableParallelism() - 1)),
);

const failed = [];
const timings = [];

function runOne(file) {
  const started = performance.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [file], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const out = [];
    const err = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    child.once("close", (code) => {
      const ms = Math.round(performance.now() - started);
      timings.push({ file, ms, ok: code === 0 });
      if (code !== 0) {
        failed.push({
          file,
          code: code ?? 1,
          output: Buffer.concat([...out, ...err]).toString("utf8").trim(),
        });
      }
      resolve();
    });
    child.once("error", (error) => {
      failed.push({ file, code: 1, output: String(error) });
      resolve();
    });
  });
}

async function worker() {
  while (queue.length) {
    const file = queue.shift();
    if (file) await runOne(file);
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));

if (verbose) {
  for (const t of timings.sort((a, b) => b.ms - a.ms)) {
    console.log(`${t.ok ? "OK" : "FAIL"} ${t.file} (${t.ms} ms)`);
  }
}

if (failed.length) {
  for (const item of failed) {
    console.error(`\n--- FAILED: ${item.file} (exit ${item.code}) ---`);
    if (item.output) console.error(item.output);
  }
  const names = failed.map((item) => item.file);
  try {
    mkdirSync(dirname(failedCache), { recursive: true });
    writeFileSync(failedCache, JSON.stringify(names), "utf8");
  } catch {}
  console.error(`\nFAILED SUMMARY (${names.length}): ${names.join(" ")}`);
  process.exitCode = 1;
} else {
  try {
    rmSync(failedCache, { force: true });
  } catch {}
}
