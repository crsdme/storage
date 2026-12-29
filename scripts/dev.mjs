import electron from "electron";
import { createServer } from "vite";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const devHome = process.env.STORAGE_HOME || join(tmpdir(), "storage-dev-home");
mkdirSync(devHome, { recursive: true });

console.log("[dev] Building server and desktop bundles...");
execFileSync(process.execPath, ["scripts/build.mjs", "--no-web"], {
  stdio: "inherit",
});

const sessionPath = join(devHome, "session.json");
let backendProc;

async function ensureBackend() {
  for (let i = 0; i < 120; i++) {
    try {
      const session = JSON.parse(readFileSync(sessionPath, "utf8"));
      if (/^http:\/\/127\.0\.0\.1:\d+$/.test(session.origin)) {
        const res = await fetch(session.origin + "/api", {
          method: "POST",
          headers: { Authorization: "Bearer " + session.agentKey },
          body: JSON.stringify({ op: "ping", actor: "DEV" }),
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok && (await res.json()).home === devHome) return session;
      }
    } catch {}
    if (!i) {
      backendProc = spawn(process.execPath, ["dist/storage.mjs", "serve"], {
        env: { ...process.env, STORAGE_HOME: devHome },
        stdio: "inherit",
        windowsHide: true,
      });
    }
    await sleep(125);
  }
  throw Error("Dev backend failed to start.");
}

const session = await ensureBackend();
const proxyConfig = {
  target: session.origin,
  changeOrigin: true,
  headers: { origin: session.origin },
};

const vite = await createServer({
  configFile: "vite.config.ts",
  server: {
    host: "127.0.0.1",
    port: 0,
    strictPort: false,
    proxy: {
      "/api": proxyConfig,
      "/objects": proxyConfig,
      "/preview": proxyConfig,
      "/download": proxyConfig,
    },
  },
});

await vite.listen();
const addr = vite.httpServer?.address();
const port = typeof addr === "object" && addr ? addr.port : 5173;
const devUrl = `http://127.0.0.1:${port}`;

console.log(`[dev] Vite HMR: ${devUrl}`);
console.log(`[dev] Isolated library: ${devHome}`);

const env = {
  ...process.env,
  STORAGE_HOME: devHome,
  STORAGE_DEV_URL: devUrl,
};
delete env.ELECTRON_RUN_AS_NODE;

const appProc = spawn(electron, ["."], { env, stdio: "inherit" });

async function shutdown(code = 0) {
  await vite.close().catch(() => {});
  if (backendProc && !backendProc.killed) {
    backendProc.kill();
  }
  process.exit(code);
}

appProc.on("exit", (code) => {
  void shutdown(code ?? 0);
});
process.on("SIGINT", () => {
  if (!appProc.killed) appProc.kill();
});
