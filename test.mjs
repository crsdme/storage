import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(3500);
  p.on("pageerror", (e) => console.log(e));
  await p.goto(new URL("Storage.html", import.meta.url).href);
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
  await btn("New");
  await p.getByPlaceholder("Title").fill("Test card");
  await p.locator("input[type=file]").setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("abc"),
  });
  await btn("Save");
  await p.locator(".detail").getByText("sample.txt").waitFor();
  await p.reload();
  await p.getByTitle("Search filters", { exact: true }).click();
  const filters = p.getByRole("region", { name: "Search filters" });
  await filters.getByRole("combobox", { name: "Attachment type" }).click();
  await p.getByRole("option", { name: ".txt", exact: true }).click();
  await p.locator(".entry").getByText("Test card", { exact: true }).waitFor();
  assert.equal(await p.locator(".entry").count(), 1);
  await filters.getByRole("button", { name: "Clear filters" }).click();
  await p.getByTitle("Search filters", { exact: true }).click();
  await p.getByPlaceholder("Search").fill("sample.txt");
  await p.locator(".entry").click();
  await btn("Edit");
  await p.getByPlaceholder("Title").fill("Changed");
  await btn("Save");
  await btn("Activity");
  await btn("Undo");
  await p.getByPlaceholder("Search").fill("Test card");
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
  await p.reload();
  await p.locator("nav .folder").getByText("Ideas", { exact: true }).click();
  await batch.nth(1).waitFor();
  assert.equal(await batch.count(), 2);
  await btn("New");
  await p.getByPlaceholder("Title").fill("Markdown draft");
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
  await btn("Settings");
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  await p.keyboard.press("Escape");
  await p.reload();
  await p.getByText("Настройки").waitFor();
  await btn("Новая папка");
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
  console.log("passed");
} finally {
  await b.close();
}
