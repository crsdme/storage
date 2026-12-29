import { spawn } from "node:child_process";

const isWin = process.platform === "win32";

function runBin(label, name, args) {
  const cmd = isWin ? "cmd.exe" : `node_modules/.bin/${name}`;
  const argv = isWin
    ? ["/d", "/s", "/c", `node_modules\\.bin\\${name}.cmd`, ...args]
    : args;
  return run(label, cmd, argv);
}

function run(label, command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks = [];
    child.stdout.on("data", (d) => chunks.push(d));
    child.stderr.on("data", (d) => chunks.push(d));
    child.once("error", (err) =>
      resolve({ label, code: 1, output: String(err) }),
    );
    child.once("close", (code) =>
      resolve({
        label,
        code: code ?? 1,
        output: Buffer.concat(chunks).toString("utf8").trim(),
      }),
    );
  });
}

const results = await Promise.all([
  runBin("tsgo", "tsgo", ["--noEmit"]),
  run("arch-check", process.execPath, ["scripts/arch-check.mjs"]),
  runBin("oxlint", "oxlint", ["--quiet", "apps", "packages"]),
]);

let failed = false;
for (const r of results) {
  if (r.code !== 0) {
    failed = true;
    console.error(`[${r.label}] failed (exit ${r.code})`);
    if (r.output) console.error(r.output);
  }
}
if (failed) process.exitCode = 1;
