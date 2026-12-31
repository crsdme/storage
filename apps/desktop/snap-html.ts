import { readFileSync } from "node:fs";
import { join } from "node:path";

const ICONS = {
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  image: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`,
  open: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>`,
  close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  chevron: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
};

let cachedFontsCss: string | undefined;
function interFontFaceCss() {
  if (cachedFontsCss !== undefined) return cachedFontsCss;
  try {
    const latin = readFileSync(join(__dirname, "fonts", "inter-latin.woff2")).toString("base64");
    const cyr = readFileSync(join(__dirname, "fonts", "inter-cyrillic.woff2")).toString("base64");
    cachedFontsCss = `
      @font-face { font-family: "Inter Variable"; font-weight: 100 900; font-display: block; src: url("data:font/woff2;base64,${latin}") format("woff2"); }
      @font-face { font-family: "Inter Variable"; font-weight: 100 900; font-display: block; unicode-range: U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116; src: url("data:font/woff2;base64,${cyr}") format("woff2"); }
    `;
  } catch {
    cachedFontsCss = "";
  }
  return cachedFontsCss;
}

export function snapHtml(ru: boolean) {
  const placeholder = ru
    ? "Быстрая запись… Enter — сохранить, Tab — тип, Ctrl+V — скриншот"
    : "Quick capture… Enter to save, Tab for type, Ctrl+V for screenshot";
  const noteLabel = ru ? "Заметка" : "Note";
  const taskLabel = ru ? "Задача" : "Task";
  const fileLabel = ru ? "Файл" : "File";
  const shotLabel = ru ? "Скриншот" : "Screen";
  const saveLabel = ru ? "Сохранить" : "Save";
  const openLabel = ru ? "Открыть Storage" : "Open Storage";
  const typeTitle = ru ? "Тип сущности (Tab)" : "Entity type (Tab)";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  ${interFontFaceCss()}
  :root {
    color-scheme: dark;
    --accent: #ffffff;
    --primary-fg: #09090b;
    --accent-soft: rgba(255, 255, 255, 0.1);
  }
  [hidden] { display: none !important; }
  * { box-sizing: border-box; font-family: "Inter Variable", "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
  html, body { margin: 0; padding: 0; background: transparent; color: #f4f4f5; overflow: hidden; user-select: none; height: 100vh; font-size: 14px; letter-spacing: -0.02em; }
  body { padding: 10px; display: flex; }
  .card { flex: 1; background: #111115; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 12px; display: flex; flex-direction: column; justify-content: space-between; padding: 12px 14px 10px; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.65); }
  .card.enter { animation: snapIn 150ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .card.leave { animation: snapOut 115ms ease-in forwards; }
  @keyframes snapIn { from { opacity: 0; transform: translateY(-7px) scale(0.985); } to { opacity: 1; transform: none; } }
  @keyframes snapOut { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-6px) scale(0.985); } }
  .top { display: flex; align-items: center; gap: 8px; }
  input { flex: 1; background: transparent; border: 0; outline: 0; color: #f4f4f5; font-size: 14px; font-weight: 450; letter-spacing: -0.02em; padding: 4px 2px; }
  input::placeholder { color: #71717a; }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 9px; border-top: 1px solid rgba(255, 255, 255, 0.09); }
  .left, .right { display: flex; align-items: center; gap: 6px; min-width: 0; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; background: #1a1a1f; color: #d4d4d8; border: 1px solid rgba(255, 255, 255, 0.11); border-radius: 7px; padding: 0 10px; font-size: 12.5px; font-weight: 500; letter-spacing: -0.015em; cursor: pointer; transition: background 0.12s, color 0.12s, border-color 0.12s; }
  button:hover:not(:disabled) { background: #23232a; color: #fff; border-color: rgba(255, 255, 255, 0.22); }
  button.iconBtn { width: 28px; padding: 0; background: transparent; border-color: transparent; color: #8c8c96; }
  button.iconBtn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.08); color: #fff; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--primary-fg); font-weight: 600; padding: 0 13px; }
  button.primary:hover:not(:disabled) { opacity: 0.88; background: var(--accent); color: var(--primary-fg); border-color: var(--accent); }
  button:disabled { opacity: 0.45; cursor: default; }
  .typeWrap { position: relative; display: inline-flex; align-items: center; height: 28px; background: #1a1a1f; border: 1px solid rgba(255, 255, 255, 0.11); border-radius: 7px; padding: 0 8px 0 9px; gap: 6px; color: #e4e4e7; transition: background 0.12s, border-color 0.12s; }
  .typeWrap:hover { background: #23232a; border-color: rgba(255, 255, 255, 0.22); }
  .typeDot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); flex: none; }
  .typeSelect { appearance: none; background: transparent; border: 0; outline: 0; color: inherit; font-size: 12.5px; font-weight: 500; padding-right: 14px; cursor: pointer; max-width: 132px; text-overflow: ellipsis; }
  .typeSelect option { background: #16161b; color: #f4f4f5; }
  .typeCaret { position: absolute; right: 7px; pointer-events: none; color: #8c8c96; display: inline-flex; }
  .chip { display: inline-flex; align-items: center; gap: 5px; height: 26px; font-size: 12px; color: #e4e4e7; background: var(--accent-soft); border: 1px solid rgba(255, 255, 255, 0.16); padding: 0 5px 0 8px; border-radius: 7px; }
  .chip button { width: 18px; height: 18px; padding: 0; border: 0; background: transparent; color: #a1a1aa; border-radius: 4px; }
  .chip button:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
  .err { font-size: 12px; color: #f87171; }
  svg { flex: none; }
</style>
</head>
<body>
  <div id="card" class="card enter">
    <div class="top">
      <input id="q" maxlength="512" autofocus placeholder="${placeholder}" />
    </div>
    <div class="bar">
      <div class="left">
        <div class="typeWrap" title="${typeTitle}">
          <span id="typeDot" class="typeDot"></span>
          <select id="entityType" class="typeSelect" aria-label="${typeTitle}"></select>
          <span class="typeCaret">${ICONS.chevron}</span>
        </div>
        <button id="capture" type="button" title="${shotLabel} (Alt+S)">${ICONS.camera}<span>${shotLabel}</span></button>
        <span id="shot" class="chip" hidden>${ICONS.image}<span id="shotName"></span><button id="clearShot" type="button">${ICONS.close}</button></span>
        <span id="err" class="err" hidden></span>
      </div>
      <div class="right">
        <button id="open" type="button" class="iconBtn" title="${openLabel}">${ICONS.open}</button>
        <button id="save" type="button" class="primary">${saveLabel}</button>
      </div>
    </div>
  </div>
  <script>
    const card = document.getElementById("card");
    const q = document.getElementById("q");
    const typeSelect = document.getElementById("entityType");
    const typeDot = document.getElementById("typeDot");
    const captureBtn = document.getElementById("capture");
    const shot = document.getElementById("shot");
    const shotName = document.getElementById("shotName");
    const clearShot = document.getElementById("clearShot");
    const err = document.getElementById("err");
    const saveBtn = document.getElementById("save");
    const openBtn = document.getElementById("open");

    let entityTypes = [
      { id: "note", name: "${noteLabel}", color: "" },
      { id: "task", name: "${taskLabel}", color: "" },
      { id: "file", name: "${fileLabel}", color: "" },
    ];
    let selectedType = "note";
    let imageSource = null;
    let busy = false;

    function syncTypeOptions() {
      const prev = selectedType;
      typeSelect.innerHTML = "";
      for (const et of entityTypes) {
        const opt = document.createElement("option");
        opt.value = et.id;
        opt.textContent = et.name;
        typeSelect.appendChild(opt);
      }
      if (!entityTypes.some((e) => e.id === prev) && entityTypes.length) {
        selectedType = entityTypes[0].id;
      }
      typeSelect.value = selectedType;
      const cur = entityTypes.find((e) => e.id === selectedType);
      typeDot.style.background = cur?.color || "var(--accent)";
    }

    function render() {
      syncTypeOptions();
      shot.hidden = !imageSource;
      shotName.textContent = imageSource === "screen" ? "screen.png" : imageSource === "clipboard" ? "screenshot.png" : "";
    }

    render();

    typeSelect.onchange = () => {
      selectedType = typeSelect.value;
      const cur = entityTypes.find((e) => e.id === selectedType);
      typeDot.style.background = cur?.color || "var(--accent)";
      q.focus();
    };
    clearShot.onclick = () => { imageSource = null; render(); q.focus(); };
    captureBtn.onclick = async () => {
      if (busy) return;
      busy = true; captureBtn.disabled = true; err.hidden = true;
      try {
        const ok = await window.storageSnap.captureScreen();
        if (ok) { imageSource = "screen"; render(); }
      } catch (e) {
        err.textContent = String(e?.message || e);
        err.hidden = false;
      } finally {
        busy = false; captureBtn.disabled = false; q.focus();
      }
    };
    openBtn.onclick = async () => {
      if (busy) return;
      const text = q.value.trim();
      const hasContent = Boolean(text || imageSource);
      busy = true;
      try {
        await window.storageSnap?.openMain(hasContent ? {
          text,
          kind: selectedType === "task" ? "task" : "note",
          entityType: selectedType,
          attachClipboardImage: imageSource === "clipboard",
          attachCapturedScreen: imageSource === "screen",
        } : undefined);
        if (hasContent) { q.value = ""; imageSource = null; render(); }
      } finally {
        busy = false;
      }
    };
    async function submit() {
      if (busy) return;
      const text = q.value.trim();
      if (!text && !imageSource) return;
      busy = true; saveBtn.disabled = true; err.hidden = true;
      try {
        await window.storageSnap.submit({
          text,
          kind: selectedType === "task" ? "task" : "note",
          entityType: selectedType,
          attachClipboardImage: imageSource === "clipboard",
          attachCapturedScreen: imageSource === "screen",
        });
        q.value = ""; imageSource = null; render();
      } catch (e) {
        err.textContent = String(e?.message || e);
        err.hidden = false;
      } finally {
        busy = false; saveBtn.disabled = false;
      }
    }
    saveBtn.onclick = submit;
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); window.storageSnap?.close(); }
      else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
      else if (e.key === "Tab") {
        e.preventDefault();
        if (entityTypes.length > 1) {
          const idx = entityTypes.findIndex((x) => x.id === selectedType);
          selectedType = entityTypes[(idx + 1) % entityTypes.length].id;
          render();
        }
      } else if (e.altKey && e.code === "KeyS") { e.preventDefault(); captureBtn.click(); }
    });
    window.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          imageSource = "clipboard";
          render();
          return;
        }
      }
    });
    window.storageSnap?.onShown?.((ctx) => {
      if (ctx && Array.isArray(ctx.entityTypes) && ctx.entityTypes.length) {
        entityTypes = ctx.entityTypes;
      }
      if (ctx && ctx.accent) {
        document.documentElement.style.setProperty("--accent", ctx.accent);
        document.documentElement.style.setProperty("--primary-fg", ctx.primaryFg || "#09090b");
      }
      render();
      card.classList.remove("leave", "enter");
      void card.offsetWidth;
      card.classList.add("enter");
      q.focus();
    });
    window.storageSnap?.onClosing?.(() => {
      card.classList.remove("enter");
      card.classList.add("leave");
    });
    window.addEventListener("focus", () => { q.focus(); });
  </script>
</body>
</html>`;
}
