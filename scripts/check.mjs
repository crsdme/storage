import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";

// Keep the existing npm scripts as the source of truth for the full suite.
const args = process.argv.slice(2);
const metrics = args.includes("--metrics");
const noBuild = args.includes("--no-build");
const changed = args.includes("--changed");
const failedOnly = args.includes("--failed");
const targets = args.filter(
  (arg) =>
    arg !== "--metrics" &&
    arg !== "--no-build" &&
    arg !== "--changed" &&
    arg !== "--failed",
);
const failedCache = "node_modules/.cache/storage-failed-tests.json";
const start = performance.now();

async function run(label, argv) {
  const child = spawn(process.execPath, argv, {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const tail = [];
  const errors = [];
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on("line", (line) => {
      const text = line.trim().slice(0, 350);
      if (
        !text ||
        /^(Debugger (listening|ending)|For help, see:)|\bpassed$/.test(text)
      )
        return;
      if (
        /error TS\d+|FAILED SUMMARY|^(?:\w*Error|Error \[|.*: Timeout \d+ms exceeded)/i.test(
          text,
        )
      ) {
        if (errors.length < 8) errors.push(text);
      }
      if (/^(?:\d+ PNG:|MCP read bytes)/.test(text)) {
        if (metrics) console.log(text);
        return;
      }
      tail.push(text);
      if (tail.length > 18) tail.shift();
    });
  }
  const code = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  if (code !== 0) {
    console.error([label, ...new Set([...errors, ...tail])].join("\n"));
    process.exitCode = code ?? 1;
    return false;
  }
  // Browser tests can log page errors even when the process exits normally.
  if (errors.length) console.error(errors.join("\n"));
  return true;
}

function resolveTest(target) {
  if (/^(?:tests\/)?test(?:-[\w-]+)?\.mjs$/.test(target)) {
    if (existsSync(target)) return target;
    const inTests = "tests/" + target.replace(/^tests\//, "");
    if (existsSync(inTests)) return inTests;
  }
  return null;
}

function changedTests() {
  const raw = execFileSync("git", ["status", "--porcelain"], {
    encoding: "utf8",
  });
  const files = raw
    .split(/\r?\n/)
    .map((line) => line.slice(3).trim().replace(/^"|"$/g, ""))
    .filter(Boolean);
  const picked = new Set();
  for (const f of files) {
    if (/^tests\/test(?:-[\w-]+)?\.mjs$/.test(f) && existsSync(f)) picked.add(f);
    else if (/focus/i.test(f)) picked.add("tests/test-focus-timer.mjs");
    else if (/updates|publish-local/i.test(f)) picked.add("tests/test-updates.mjs");
    else if (/backup/i.test(f)) picked.add("tests/test-backup.mjs");
    else if (/file-export/i.test(f)) picked.add("tests/test-file-export.mjs");
    else if (/file-folder|file-view|gallery/i.test(f)) {
      picked.add("tests/test-file-view.mjs");
      picked.add("tests/test-gallery-copy.mjs");
    } else if (/apps\/desktop\//i.test(f)) picked.add("tests/test-desktop.mjs");
    else if (/apps\/server\/|apps\/web\/|packages\//i.test(f)) {
      picked.add("tests/test-local.mjs");
    }
  }
  return picked.size ? [...picked] : ["tests/test-local.mjs"];
}

const npm = (script) =>
  run(script, [process.env.npm_execpath, "--silent", "run", script]);

if (failedOnly) {
  let list = [];
  try {
    if (existsSync(failedCache))
      list = JSON.parse(readFileSync(failedCache, "utf8")).filter(existsSync);
  } catch {}
  if (!list.length) {
    console.log("No cached failed tests.");
  } else if (noBuild || (await npm("build"))) {
    await run("tests", ["scripts/run-tests.mjs", ...list]);
  }
} else if (changed) {
  const unique = changedTests();
  if (noBuild || (await npm("build"))) {
    if (unique.length === 1) await run(unique[0], [unique[0]]);
    else await run("tests", ["scripts/run-tests.mjs", ...unique]);
  }
} else if (!targets.length) {
  await npm("test");
} else if (
  targets.length === 1 &&
  ["arch", "lint", "typecheck", "build", "test", "desktop", "portable"].includes(
    targets[0],
  )
) {
  await npm(targets[0]);
} else {
  const resolvedTests = targets.map(resolveTest);
  if (resolvedTests.every(Boolean)) {
    if (noBuild || (await npm("build"))) {
      const unique = [...new Set(resolvedTests)];
      if (unique.length === 1) await run(unique[0], [unique[0]]);
      else await run("tests", ["scripts/run-tests.mjs", ...unique]);
    }
  } else {
    console.error("Unknown check. / Неизвестная проверка.");
    process.exitCode = 2;
  }
}
if (metrics) console.log(Math.round(performance.now() - start) + " ms");
