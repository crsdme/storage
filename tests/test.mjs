import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const b = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(3500);
  p.on("pageerror", (e) => console.log(e));
  await p.goto(new URL("../Storage.html", import.meta.url).href);
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.locator(".detail img").waitFor();
  const demoImage = p.locator(".detail .attachmentPreview").first();
  await demoImage.click();
  const gallery = p.getByRole("dialog", { name: "Attachment gallery" });
  await gallery.getByRole("img").waitFor();
  const bounds = await gallery.boundingBox();
  assert.equal(Math.round(bounds.width), 1440);
  assert.equal(Math.round(bounds.height), 900);
  await p.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });
  assert.ok(
    await demoImage.evaluate((button) => document.activeElement === button),
  );
  await p.screenshot({ path: process.env.TEMP + "/storage-shot.png" });
  await p.locator("nav button").filter({ hasText: "Board" }).click();
  await p.locator(".quick input").fill("Board test");
  await p.locator(".quick input").press("Enter");
  const status = p.getByRole("combobox", { name: "Task status Board test" });
  const boardCard = p.locator(".boardCard").filter({ hasText: "Board test" });
  const lane = p.getByRole("region", { name: "In progress", exact: true });
  await boardCard.locator(".boardGrip").hover();
  await p.mouse.down();
  const laneBox = await lane.boundingBox();
  await p.mouse.move(laneBox.x + 32, laneBox.y + 58, { steps: 12 });
  await p.mouse.move(laneBox.x + 36, laneBox.y + 61);
  await lane.locator(".boardPreview").waitFor();
  assert.equal(await lane.locator(".boardPreview").textContent(), "Board test");
  await p.mouse.up();
  await lane.locator(".boardCard").getByText("Board test").waitFor();
  assert.equal(await p.locator(".boardPreview").count(), 0);
  await p.getByRole("button", { name: "Board columns" }).click();
  await p.getByText("Add column", { exact: true }).click();
  await p.locator(".columnEditor input").fill("Review");
  await p.locator(".columnEditor input").press("Enter");
  await p.getByRole("region", { name: "Review", exact: true }).waitFor();
  const trigger = await status.boundingBox();
  await status.press("Enter");
  await p.getByRole("option", { name: "To do" }).waitFor();
  const menu = await p.locator(".choiceMenu").boundingBox();
  assert.ok(Math.abs(trigger.x - menu.x) < 2 && menu.x + menu.width <= 1440);
  await p.keyboard.press("End");
  await p.locator('[role="option"]:focus').getByText("Done").waitFor();
  await p.keyboard.press("Enter");
  await p
    .getByRole("region", { name: "Done", exact: true })
    .getByText("Board test")
    .waitFor();
  await p.locator("nav button").filter({ hasText: "Inbox" }).click();
  await btn("New");
  await p.getByPlaceholder("Title").fill("Test card");
  await p.locator(".form details summary").first().click();
  await p.getByLabel("Tags", { exact: true }).fill("Work, #WORK, draft");
  await p.getByRole("button", { name: "Green", exact: true }).press("Space");
  await p.locator("input[type=file]").setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("abc"),
  });
  await btn("Save");
  await p.locator(".detail").getByText("sample.txt").waitFor();
  await p.locator(".detail h2").getByTitle("Green").waitFor();
  assert.equal(await p.locator(".inlineTagChip").count(), 2);
  await p.getByRole("button", { name: "#work", exact: true }).click();
  assert.equal(await p.locator(".entry").count(), 1);
  const filters = p.getByRole("region", { name: "Search filters" });
  if (!(await filters.isVisible()))
    await p.getByTitle("Filters", { exact: true }).click();
  await filters.getByRole("button", { name: "Clear" }).click();
  await p.reload();
  await p.getByTitle("Filters", { exact: true }).click();
  await filters.getByRole("combobox", { name: "Label color" }).click();
  await p.getByRole("option", { name: "Green" }).click();
  assert.equal(await p.locator(".entry").count(), 1);
  await p.locator(".entry").getByTitle("Green").waitFor();
  await filters.getByRole("combobox", { name: "Attachment type" }).click();
  await p.getByRole("option", { name: ".txt", exact: true }).click();
  await p.locator(".entry").getByText("Test card", { exact: true }).waitFor();
  assert.equal(await p.locator(".entry").count(), 1);
  await filters.getByRole("button", { name: "Clear" }).click();
  await p.keyboard.press("Escape");
  await p.getByPlaceholder("Search").fill("sample.txt");
  await p.locator(".entry").click();
  await btn("Edit");
  assert.equal(
    await p.getByLabel("Tags", { exact: true }).inputValue(),
    "work,draft",
  );
  await p.getByLabel("Tags", { exact: true }).fill("");
  await btn("No label");
  assert.equal(await p.locator(".cardTemplates").count(), 0);
  await p.getByPlaceholder("Title").fill("Changed");
  await btn("Save");
  assert.equal(await p.locator(".inlineTagChip").count(), 0);
  assert.equal(await p.locator(".detail .colorDot").count(), 0);
  await btn("Activity");
  await btn("Undo");
  await p.getByPlaceholder("Search").fill("Test card");
  await p.locator(".entry").getByTitle("Green").waitFor();
  assert.equal(await p.locator(".entry").count(), 1);
  await p.locator("nav button").filter({ hasText: "Inbox" }).click();
  for (const suffix of ["A", "B"]) {
    await p.locator(".quick input").fill("Demo batch " + suffix);
    await p.locator(".quick input").press("Enter");
    await p
      .locator(".entry")
      .getByText("Demo batch " + suffix, { exact: true })
      .waitFor();
  }
  const batch = p.locator(".entry").filter({ hasText: "Demo batch" });
  await batch.first().click();
  await batch.last().click({ modifiers: ["Control"] });
  await p
    .locator(".selectionBar")
    .getByText("Selected: 2", { exact: true })
    .waitFor();
  await btn("Move selected");
  await p.getByRole("option", { name: "Ideas", exact: true }).click();
  await p.getByRole("heading", { name: "Ideas", exact: true }).waitFor();
  await p
    .locator("nav .folder")
    .getByText("Ideas", { exact: true })
    .click({ button: "right" });
  await p.getByRole("menuitem", { name: "Add to favorites" }).click();
  await p.locator("nav .favoriteFolder").waitFor();
  await p.reload();
  await p
    .locator("nav .favoriteFolder")
    .getByText("Ideas", { exact: true })
    .click();
  await batch.nth(1).waitFor();
  assert.equal(await batch.count(), 2);
  await batch.getByText("Demo batch A").click();
  await p.locator(".detail").getByTitle("Pin", { exact: true }).click();
  await p
    .locator("section")
    .filter({ hasText: "Pinned" })
    .getByText("Demo batch A", { exact: true })
    .waitFor();
  await p.locator(".detail").getByTitle("Unpin", { exact: true }).click();
  await p.getByText("Similar materials", { exact: true }).click();
  const similar = p.locator(".similarCards button");
  await similar.getByText("Demo batch B").waitFor();
  assert.equal(await similar.count(), 1);
  await similar.click();
  await p.locator(".detail h2").getByText("Demo batch B").waitFor();
  assert.equal(await p.locator(".similarCards[open]").count(), 0);
  await btn("New");
  await p.getByPlaceholder("Title").fill("Weekly sync");
  await p.locator(".form details summary").first().click();
  await btn("Meeting");
  await p.getByRole("combobox", { name: "Repeat" }).click();
  await p.getByRole("option", { name: "Weekly", exact: true }).click();
  const firstDue = await p
    .locator(".dateTrigger")
    .first()
    .getAttribute("data-value");
  assert.equal(await p.getByPlaceholder("Title").inputValue(), "Weekly sync");
  assert.match(await p.locator(".form textarea").inputValue(), /Agenda/);
  assert.equal(await p.getByPlaceholder("Step", { exact: true }).count(), 3);
  await btn("Save");
  await p.locator(".detail h2").getByText("Weekly sync").waitFor();
  await p.locator(".detail").getByRole("checkbox", { name: "Share meeting notes" }).waitFor();
  const weekly = p.locator(".entry").filter({ hasText: "Weekly sync" }).first();
  await weekly.locator(".blurb").waitFor();
  await p.getByTitle("Settings").click();
  await btn("Appearance");
  for (const name of [
    "Description",
    "Folder or type",
    "Step progress",
    "Due date",
    "Modified time",
  ])
    await p.getByRole("switch", { name, exact: true }).click();
  await p.keyboard.press("Escape");
  assert.equal(await weekly.locator(".blurb,small").count(), 0);
  await p
    .locator(".detail")
    .getByText(/Agenda/)
    .first()
    .waitFor();
  await p.locator(".detail").getByRole("checkbox", { name: "Share meeting notes" }).waitFor();
  await p.locator(".detail header").getByRole("checkbox").click();
  await btn("Edit");
  const nextDue = await p
    .locator(".dateTrigger")
    .first()
    .getAttribute("data-value");
  assert.equal(Date.parse(nextDue) - Date.parse(firstDue), 7 * 86400000);
  await p.keyboard.press("Escape");
  await btn("New");
  await p.getByPlaceholder("Title").fill("Markdown draft");
  await p.locator(".form details summary").first().click();
  await p.locator(".cardLinks summary").click();
  await p.getByLabel("Link a card").fill("Demo batch A");
  await p.locator(".linkResults button").click();
  const markdown = [
    "## Preview heading",
    "",
    "- **First item**",
    "- `code`",
    "",
    "[Web](https://example.invalid/path) [Blocked](javascript:void(0))",
    "",
    "![Image caption](https://example.invalid/image.png)",
    "",
    "<b>Raw HTML</b>",
  ].join("\n");
  await p.getByPlaceholder("Add a description…").fill(markdown);
  assert.equal(await p.locator(".cardTemplates").count(), 0);
  await p.getByRole("checkbox", { name: "Markdown" }).check();
  await btn("Preview");
  const preview = p.getByRole("region", { name: "Markdown preview" });
  await preview.getByRole("heading", { name: "Preview heading" }).waitFor();
  assert.equal(await preview.locator("li").count(), 2);
  assert.equal(
    await preview.getByRole("link", { name: "Web" }).getAttribute("href"),
    "https://example.invalid/path",
  );
  assert.equal(await preview.getByRole("link", { name: "Blocked" }).count(), 0);
  assert.equal(await preview.locator("img, b").count(), 0);
  await btn("Back to editing");
  assert.equal(
    await p.getByPlaceholder("Add a description…").inputValue(),
    markdown,
  );
  await btn("Save");
  await p
    .locator(".detail .markdownBody")
    .getByRole("heading", { name: "Preview heading" })
    .waitFor();
  await p
    .locator(".detail .cardLinks button")
    .filter({ hasText: "Demo batch A" })
    .click();
  await p.getByRole("heading", { name: "Backlinks" }).waitFor();
  await p
    .locator(".detail .cardLinks button")
    .filter({ hasText: "Markdown draft" })
    .click();
  await p.locator(".detail h2").getByText("Markdown draft").waitFor();
  await p.locator(".detail footer").getByTitle("More actions").click();
  await p.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await p.locator(".confirmDialog").getByText("Move to Trash").click();
  await btn("Trash");
  await btn("Restore");
  await p.locator(".detail h2").getByText("Markdown draft").waitFor();
  await btn("Activity");
  await p
    .locator(".event")
    .first()
    .getByText(/Restored/)
    .waitFor();
  await p.locator(".event").first().getByText("Markdown draft").click();
  await p
    .locator(".entry")
    .filter({ hasText: "Markdown draft" })
    .click({ button: "right" });
  const exporting = p.waitForEvent("download");
  await p.getByRole("menuitem", { name: "Export to Markdown" }).click();
  const file = await exporting;
  assert.equal(file.suggestedFilename(), "Markdown draft.md");
  const exported = readFileSync(await file.path(), "utf8");
  assert.ok(exported.includes(markdown));
  assert.match(exported, /## Linked cards\n\n- Demo batch A/);
  await btn("Settings");
  await p.locator(".settingTabs").getByText("Sidebar", { exact: true }).click();
  assert.equal(await p.locator(".sidebarOptions input").count(), 12);
  await p.getByRole("switch", { name: "Inbox", exact: true }).click();
  await p.keyboard.press("Escape");
  await p.reload();
  await p.locator("nav").waitFor();
  assert.equal(
    await p.locator("nav").getByText("Inbox", { exact: true }).count(),
    0,
  );
  await p.keyboard.press("Control+k");
  await p.getByRole("combobox").fill("Inbox");
  await p.getByRole("combobox").press("Enter");
  await p.getByRole("heading", { name: "Inbox", exact: true }).waitFor();
  await p.setViewportSize({ width: 1366, height: 440 });
  const scroll = await p
    .locator("nav")
    .evaluate(
      (el) => (el.scrollTop = Math.min(64, el.scrollHeight - el.clientHeight)),
    );
  assert.ok(scroll > 0);
  await p.keyboard.press("Control+b");
  await p.locator("nav").waitFor({ state: "hidden" });
  await p.keyboard.press("Control+b");
  await p.locator("nav").waitFor();
  assert.equal(await p.locator("nav").evaluate((el) => el.scrollTop), scroll);
  await p.setViewportSize({ width: 1440, height: 900 });
  await btn("Settings");
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  await p.keyboard.press("Escape");
  await p.reload();
  await p.getByTitle("Настройки").waitFor();
  await p.getByTitle("Новый список").click();
  await p.getByPlaceholder("Название").fill("Проект");
  await btn("Сохранить");
  await p.getByRole("heading", { name: "Проект" }).waitFor();
  for (const width of [1366, 940]) {
    await p.setViewportSize({ width, height: 768 });
    await p.reload();
    await p.locator(".detail img").waitFor();
    assert.ok(
      await p
        .locator(".detail")
        .evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
    );
    await btn("Закрыть");
    if (width === 940) await btn("Боковая панель");
    await p.locator("nav button").filter({ hasText: "Файлы" }).click();
    await p.locator(".grid").first().waitFor();
  }
  await p.setViewportSize({ width: 1280, height: 610 });
  await p.reload();
  await btn("Закрыть");
  const quick = p.locator(".quick input");
  for (let i = 1; i <= 16; i++) {
    await quick.fill("Съёмка " + i);
    await quick.press("Enter");
  }
  const series = p.locator(".entry").filter({ hasText: "Съёмка " });
  await series.nth(15).waitFor();
  await series.first().click();
  await series.nth(3).click({ modifiers: ["Shift"] });
  await p.locator(".scroll").evaluate((el) => (el.scrollTop = el.scrollHeight));
  const bar = p.locator(".selectionBar");
  await bar.getByText("Выбрано: 4").waitFor();
  const top = await p.locator(".scroll").boundingBox();
  assert.ok(
    (await bar.boundingBox()).y >= top.y &&
      (await bar.boundingBox()).y < top.y + 12,
  );
  await bar.getByText("Удалить выбранное").click();
  await p.locator(".confirmDialog").getByText("В корзину").click();
  await bar.waitFor({ state: "detached" });
  assert.equal(await series.count(), 12);
  console.log("passed");
} finally {
  await b.close();
}
