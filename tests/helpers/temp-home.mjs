import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function withTempHome(prefix = "storage-test-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  const env = { ...process.env, STORAGE_HOME: dir };
  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  return { dir, env, cleanup };
}
