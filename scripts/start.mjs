import electron from "electron";
import { spawn } from "node:child_process";
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, ["."], { env, stdio: "inherit" });
child.on("exit", (code) => (process.exitCode = code ?? 1));
