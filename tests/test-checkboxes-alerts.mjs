import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { library } from "../dist/library.mjs";
import { scheduler, windowsAlert } from "../dist/reminders.mjs";

const CHECKED_BG = "rgb(57, 107, 234)";

async function readBox(locator) {
  return locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const after = getComputedStyle(el, "::after");
    const rect = el.getBoundingClientRect();
    return {
      w: Math.round(rect.width),
      h: Math.round(rect.height),
      appearance: cs.appearance,
      radius: cs.borderRadius,
      bg: cs.backgroundColor,
      outlineWidth: cs.outlineWidth,
      outlineStyle: cs.outlineStyle,
      flexShrink: cs.flexShrink,
      afterContent: after.content,
    };
  });
}

const b = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 860 } });
  p.setDefaultTimeout(4000);
  await p.goto(new URL("../Storage.html", import.meta.url).href);

  // 1. Task list checkbox
  const taskRow = p.locator(".row").filter({ hasText: "Launch checklist" });
  const listCheck = taskRow.locator('input.taskCheck[type="checkbox"]');
  await listCheck.waitFor();
  const baseList = await readBox(listCheck);
  assert.equal(baseList.w, 17);
  assert.equal(baseList.h, 17);
  assert.equal(baseList.appearance, "none");
  assert.equal(baseList.radius, "5px");

  await listCheck.hover();
  const hoveredList = await readBox(listCheck);
  assert.equal(hoveredList.outlineWidth, "2px");
  assert.equal(hoveredList.outlineStyle, "solid");

  await listCheck.click();
  assert.equal(await listCheck.isChecked(), true);
  const checkedList = await readBox(listCheck);
  assert.equal(checkedList.bg, CHECKED_BG);
  assert.equal(checkedList.afterContent, '""');

  // 2. Details panel checkbox (stays in sync with list)
  await taskRow.locator(".entry").click();
  const detailCheck = p.locator('.detail header input.taskCheck[type="checkbox"]');
  await detailCheck.waitFor();
  assert.equal(await detailCheck.isChecked(), true);
  const checkedDetail = await readBox(detailCheck);
  assert.equal(checkedDetail.w, 17);
  assert.equal(checkedDetail.h, 17);
  assert.equal(checkedDetail.bg, CHECKED_BG);
  await detailCheck.hover();
  assert.equal((await readBox(detailCheck)).outlineWidth, "2px");
  await detailCheck.click();
  assert.equal(await listCheck.isChecked(), false);

  // 3. Editor Markdown checkbox
  await p.locator(".detail").getByRole("button", { name: "Edit" }).click();
  const mdCheck = p.getByRole("checkbox", { name: "Markdown" });
  await mdCheck.waitFor();
  const baseMd = await readBox(mdCheck);
  assert.equal(baseMd.w, 17);
  assert.equal(baseMd.h, 17);
  assert.equal(baseMd.appearance, "none");
  assert.equal(baseMd.radius, "5px");
  await mdCheck.hover();
  assert.equal((await readBox(mdCheck)).outlineWidth, "2px");
  await mdCheck.check();
  const checkedMd = await readBox(mdCheck);
  assert.equal(checkedMd.bg, CHECKED_BG);
  assert.equal(checkedMd.afterContent, '""');
  await p.keyboard.press("Escape");

  // 4. Settings switches (hover, size, checked color)
  await p.getByRole("button", { name: "Settings", exact: true }).click();
  await p.getByRole("button", { name: "Appearance" }).click();
  const sw = p.getByRole("switch", { name: "Compact rows" });
  await sw.waitFor();
  const baseSw = await readBox(sw);
  assert.equal(baseSw.w, 33);
  assert.equal(baseSw.h, 19);
  assert.equal(baseSw.flexShrink, "0");
  await sw.hover();
  assert.equal((await readBox(sw)).outlineWidth, "2px");
  await sw.click();
  await sw.evaluate(
    (el, expected) =>
      new Promise((resolve, reject) => {
        const start = performance.now();
        const check = () => {
          if (getComputedStyle(el).backgroundColor === expected) resolve();
          else if (performance.now() - start > 1000)
            reject(
              new Error(
                `Expected ${expected}, got ${getComputedStyle(el).backgroundColor}`,
              ),
            );
          else requestAnimationFrame(check);
        };
        check();
      }),
    CHECKED_BG,
  );
} finally {
  await b.close();
}

// 5. Windows toast payload formatting (single and grouped reminders)
if (process.platform === "win32") {
  const single = await windowsAlert("Проверить уведомление <1>", true);
  assert.match(single.stdout, /placement="appLogoOverride".*icon\.png/);
  assert.match(single.stdout, /<text>Проверить уведомление &lt;1&gt;<\/text>/);

  const home = mkdtempSync(join(tmpdir(), "Storage-alerts-test-"));
  const lib = await library(home);
  try {
    const past = "2020-01-01T00:00:00.000Z";
    await lib.run("add", { name: "Задача A", remind: past, kind: "task" });
    await lib.run("add", { name: "Задача B", remind: past, kind: "task" });
    const captured = [];
    const clock = scheduler(lib, async (msg) => {
      captured.push(msg);
      const { stdout } = await windowsAlert(msg, true);
      assert.match(stdout, /<text>Reminders \(2\)<\/text>/);
      assert.match(stdout, /<text>• Задача A\r?\n• Задача B<\/text>/);
    });
    await clock.tick();
    await clock.stop();
    assert.equal(captured.length, 1);
  } finally {
    await lib.close();
    rmSync(home, { recursive: true, force: true });
  }
}
