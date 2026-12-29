import { readFileSync } from "node:fs";
import { join } from "node:path";

const ICONS = {
  note: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>`,
  task: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/><path d="m9 12 2 2 4-4"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  image: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`,
  open: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>`,
  close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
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
    ? "Быстрая запись… Enter — сохранить, Ctrl+V — скриншот"
    : "Quick capture… Enter to save, Ctrl+V for screenshot";
  const noteLabel = ru ? "Заметка" : "Note";
  const taskLabel = ru ? "Задача" : "Task";
  const shotLabel = ru ? "Скриншот" : "Screen";
  const saveLabel = ru ? "Сохранить" : "Save";
  const openLabel = ru ? "Открыть Storage" : "Open Storage";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  ${interFontFaceCss()}
  [hidden] { display: none !important; }
  * { box-sizing: border-box; font-family: "Inter Variable", "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
  html, body { margin: 0; padding: 0; background: transparent; color: #e9e9ed; overflow: hidden; user-select: none; height: 100vh; font-size: 14px; letter-spacing: -0.02em; }
  body { padding: 10px; display: flex; }
  .card { flex: 1; background: #0e0e0e; border: 1px solid #ffffff1c; border-radius: 12px; display: flex; flex-direction: column; justify-content: space-between; padding: 12px 14px 10px; box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55); }
  .card.enter { animation: snapIn 150ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .card.leave { animation: snapOut 115ms ease-in forwards; }
  @keyframes snapIn { from { opacity: 0; transform: translateY(-7px) scale(0.985); } to { opacity: 1; transform: none; } }
  @keyframes snapOut { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-6px) scale(0.985); } }
  .top { display: flex; align-items: center; gap: 8px; }
  input { flex: 1; background: transparent; border: 0; outline: 0; color: #f5f5f8; font-size: 14px; font-weight: 450; letter-spacing: -0.02em; padding: 4px 2px; }
  input::placeholder { color: #6e6e78; }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 9px; border-top: 1px solid #ffffff10; }
  .left, .right { display: flex; align-items: center; gap: 6px; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; background: #18181b; color: #c8c8d2; border: 1px solid #ffffff14; border-radius: 7px; padding: 0 10px; font-size: 12.5px; font-weight: 500; letter-spacing: -0.015em; cursor: pointer; transition: background 0.12s, color 0.12s, border-color 0.12s; }
  button:hover { background: #232328; color: #fff; border-color: #ffffff24; }
  button.iconBtn { width: 28px; padding: 0; background: transparent; border-color: transparent; color: #8c8c96; }
  button.iconBtn:hover { background: #ffffff10; color: #fff; }
  button.primary { background: #3469ee; border-color: #487efa; color: #fff; padding: 0 12px; }
  button.primary:hover { background: #487efa; }
  button:disabled { opacity: 0.5; cursor: default; }
  .chip { display: inline-flex; align-items: center; gap: 5px; height: 26px; font-size: 12px; color: #a8c1ff; background: #3469ee22; border: 1px solid #487efa33; padding: 0 6px 0 8px; border-radius: 7px; }
  .chip button { width: 18px; height: 18px; padding: 0; border: 0; background: transparent; color: #a8c1ff; border-radius: 4px; }
  .chip button:hover { background: #ffffff18; color: #fff; }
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
        <button id="kind" type="button">${ICONS.note}<span>${noteLabel}</span></button>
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
    const kindBtn = document.getElementById("kind");
    const captureBtn = document.getElementById("capture");
    const shot = document.getElementById("shot");
    const shotName = document.getElementById("shotName");
    const clearShot = document.getElementById("clearShot");
    const err = document.getElementById("err");
    const saveBtn = document.getElementById("save");
    const openBtn = document.getElementById("open");
    let kind = "note";
    let imageSource = null;
    let busy = false;
    function render() {
      kindBtn.innerHTML = (kind === "task" ? '${ICONS.task}' : '${ICONS.note}') + '<span>' + (kind === "task" ? "${taskLabel}" : "${noteLabel}") + '</span>';
      shot.hidden = !imageSource;
      shotName.textContent = imageSource === "screen" ? "screen.png" : imageSource === "clipboard" ? "screenshot.png" : "";
    }
    kindBtn.onclick = () => { kind = kind === "note" ? "task" : "note"; render(); q.focus(); };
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
          kind,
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
        await window.storageSnap.submit({ text, kind, attachClipboardImage: imageSource === "clipboard", attachCapturedScreen: imageSource === "screen" });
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
      else if (e.key === "Tab") { e.preventDefault(); kindBtn.click(); }
      else if (e.altKey && e.code === "KeyS") { e.preventDefault(); captureBtn.click(); }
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
    window.storageSnap?.onShown?.(() => {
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
