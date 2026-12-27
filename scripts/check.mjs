import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";

// Keep the existing npm scripts as the source of truth for the full suite.
const args = process.argv.slice(2);
const metrics = args.includes("--metrics");
const targets = args.filter((arg) => arg !== "--metrics");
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
        /error TS\d+|^(?:\w*Error|Error \[|.*: Timeout \d+ms exceeded)/i.test(
          text,
        )
      ) {
        if (errors.length < 6) errors.push(text);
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

const resolvedTests = targets.map(resolveTest);
const npm = (script) =>
  run(script, [process.env.npm_execpath, "--silent", "run", script]);
if (!targets.length) await npm("test");
else if (
  targets.length === 1 &&
  ["arch", "lint", "typecheck", "build", "test", "desktop", "portable"].includes(
    targets[0],
  )
)
  await npm(targets[0]);
else if (resolvedTests.every(Boolean)) {
  if (await npm("build")) {
    const unique = [...new Set(resolvedTests)];
    if (unique.length === 1) await run(unique[0], [unique[0]]);
    else await run("tests", ["scripts/run-tests.mjs", ...unique]);
  }
} else {
  console.error("Unknown check. / Неизвестная проверка.");
  process.exitCode = 2;
}
if (metrics) console.log(Math.round(performance.now() - start) + " ms");
