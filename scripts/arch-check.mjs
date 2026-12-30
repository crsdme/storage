import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const ROOT = process.cwd();
const MAX_LINES = 400;
const FILE_LIMITS = {
  "apps/web/app.tsx": 450,
};
const ALLOWED_WEB_ROOT = new Set([
  "app.tsx",
  "index.html",
  "package.json",
  "style.css",
  "workspace.css",
]);
const ALLOWED_CYRILLIC_FILES = new Set([
  "apps/web/lib/quick-parse.ts",
  "apps/web/lib/similarity.ts",
  "apps/web/features/board/board-columns.tsx",
  "apps/web/features/settings/settings-panel.tsx",
]);

const errors = [];

function walk(dir, extRe = /\.(ts|tsx)$/) {
  const result = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full, extRe));
    else if (extRe.test(entry.name)) result.push(full);
  }
  return result;
}

function norm(p) {
  return relative(ROOT, p).replace(/\\/g, "/");
}

function importsOf(file, text) {
  const list = [];
  const re = /(?:from|import)\s+["'](\.[^"']+)["']/g;
  for (const m of text.matchAll(re)) {
    const target = norm(resolve(dirname(file), m[1]));
    list.push(target);
  }
  return list;
}

for (const entry of readdirSync(resolve(ROOT, "apps/web"), {
  withFileTypes: true,
})) {
  if (!entry.isDirectory() && !ALLOWED_WEB_ROOT.has(entry.name)) {
    errors.push(
      `apps/web/${entry.name}: place modules in apps/web/{lib,hooks,components,features}/ instead of the web root.`,
    );
  }
}

const files = [...walk(resolve(ROOT, "apps")), ...walk(resolve(ROOT, "packages"))];

for (const file of files) {
  const rel = norm(file);
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/).length;
  const limit = FILE_LIMITS[rel] ?? MAX_LINES;
  if (lines > limit) {
    errors.push(
      `${rel}: ${lines} lines exceeds limit of ${limit}. Split into focused modules.`,
    );
  }

  if (rel.startsWith("apps/web/") && !rel.startsWith("apps/web/locales/")) {
    if (/\bwords\s*\[/.test(text)) {
      errors.push(`${rel}: legacy words[] indexing is forbidden; use apps/web/locales.`);
    }
    if (/\bru\s*\?/.test(text) || /\blang\s*===\s*["'](?:ru|en)["']\s*\?/.test(text)) {
      errors.push(
        `${rel}: inline i18n ternaries (ru ? ... / lang === "ru" ?) are forbidden; add keys to apps/web/locales/{en,ru}/*.ts and use msg()/t().`,
      );
    }
    if (!ALLOWED_CYRILLIC_FILES.has(rel)) {
      const hasCyrillicString = text
        .split(/\r?\n/)
        .some((line) => !/^\s*\/\//.test(line) && /[А-Яа-яЁё]/.test(line));
      if (hasCyrillicString) {
        errors.push(
          `${rel}: hardcoded Cyrillic strings outside apps/web/locales/ are forbidden; move translations to locales/{en,ru}/*.ts.`,
        );
      }
    }
    if (
      !rel.startsWith("apps/web/components/ui/") &&
      /from\s+["']@radix-ui\//.test(text)
    ) {
      errors.push(
        `${rel}: direct @radix-ui/* imports are forbidden outside apps/web/components/ui/; use UI kit wrappers.`,
      );
    }
  }

  if (rel === "apps/desktop/preload.ts" || rel === "packages/contracts/index.ts") {
    if (/from\s+["'](?:zod|\.?\/zod-schemas)["']/.test(text)) {
      errors.push(
        `${rel}: must stay zero-dependency (no zod import) so sandboxed Electron preload never bundles/requires zod.`,
      );
    }
  }

  for (const imp of importsOf(file, text)) {
    if (rel.startsWith("packages/contracts/")) {
      if (imp.startsWith("apps/") || imp.startsWith("packages/client/")) {
        errors.push(`${rel}: contracts must not import ${imp}`);
      }
    } else if (rel.startsWith("packages/client/")) {
      if (imp.startsWith("apps/")) {
        errors.push(`${rel}: client must not import ${imp}`);
      }
    } else if (
      rel.startsWith("apps/server/") ||
      rel.startsWith("apps/cli/") ||
      rel.startsWith("apps/mcp/")
    ) {
      if (imp.startsWith("apps/web/") || imp.startsWith("apps/desktop/")) {
        errors.push(`${rel}: backend/cli/mcp must not import ${imp}`);
      }
    } else if (
      rel.startsWith("apps/web/lib/") ||
      rel.startsWith("apps/web/locales/")
    ) {
      if (
        imp.startsWith("apps/web/hooks/") ||
        imp.startsWith("apps/web/stores/") ||
        imp.startsWith("apps/web/contexts/") ||
        imp.startsWith("apps/web/components/") ||
        imp.startsWith("apps/web/features/") ||
        imp === "apps/web/app"
      ) {
        errors.push(`${rel}: web/lib and locales must stay UI-free (imports ${imp})`);
      }
    } else if (
      rel.startsWith("apps/web/hooks/") ||
      rel.startsWith("apps/web/stores/") ||
      rel.startsWith("apps/web/contexts/") ||
      rel.startsWith("apps/web/components/") ||
      rel.startsWith("apps/web/features/")
    ) {
      if (imp === "apps/web/app") {
        errors.push(`${rel}: must not import apps/web/app.tsx`);
      }
    }
  }
}

for (const css of walk(resolve(ROOT, "apps/web"), /\.css$/)) {
  const rel = norm(css);
  const lines = readFileSync(css, "utf8").split(/\r?\n/).length;
  if (lines > MAX_LINES) {
    errors.push(
      `${rel}: ${lines} lines exceeds limit of ${MAX_LINES}. Split into apps/web/styles/ modules.`,
    );
  }
}

if (errors.length) {
  console.error("Architecture check failed:\n" + errors.join("\n"));
  process.exit(1);
}
