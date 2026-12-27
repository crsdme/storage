import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-links-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed", "--body", "Seed");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

let currentRev = 0;
async function uiApi(op, arg = {}) {
  const payload =
    op === "put" && arg.rev === undefined ? { ...arg, rev: currentRev } : arg;
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg: payload }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${op} failed (${res.status}): ${text}`);
  const data = JSON.parse(text);
  if (typeof data?.rev === "number") currentRev = data.rev;
  return data;
}

await uiApi("sync", {});

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Architecture Hub",
    body: "Overview references [[API Spec]] and [[Missing Note]].",
    folder: "inbox",
    type: 32,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [],
  },
});
await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "API Spec",
    body: "Detailed spec for [[Release Plan]].",
    bodyFormat: "markdown",
    folder: "inbox",
    type: 32,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [],
  },
});
await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Release Plan",
    body: "Target dates and milestones.",
    folder: "inbox",
    type: 32,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [],
  },
});

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(9000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });

  // 1. Open Architecture Hub: verify clickable [[API Spec]] and muted [[Missing Note]].
  await page.getByText("Architecture Hub").first().click();
  const detail = page.locator("aside.detail");
  await detail.waitFor();
  await detail.locator(".wikiLinkMissing", { hasText: "[[Missing Note]]" }).waitFor();
  await detail.locator("button.wikiLink", { hasText: "API Spec" }).click();

  // 2. Now on API Spec (Markdown): verify Backlinks shows Architecture Hub and SVG graph works.
  await detail.locator("h2", { hasText: "API Spec" }).waitFor();
  await detail.locator(".cardLinks", { hasText: "Backlinks" }).waitFor();
  await detail
    .locator(".cardLinks section", { hasText: "Backlinks" })
    .getByRole("button", { name: /Architecture Hub/ })
    .waitFor();

  // Open link graph and click on "Release Plan" node inside the SVG.
  await detail.locator(".linkGraphWrap summary").click();
  const graph = detail.locator("svg.linkGraph");
  await graph.waitFor();
  await graph.locator(".graphNode", { hasText: "Release Plan" }).click();

  // 3. Now on Release Plan: Backlinks shows API Spec.
  await detail.locator("h2", { hasText: "Release Plan" }).waitFor();
  await detail
    .locator(".cardLinks section", { hasText: "Backlinks" })
    .getByRole("button", { name: /API Spec/ })
    .waitFor();

  assert.deepEqual(pageErrors, []);
  console.log("Wiki-links, Backlinks and interactive SVG link graph passed");
} finally {
  await browser.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
