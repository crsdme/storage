import { useEffect } from "react";

const STORAGE_KEY = "storage:right-panel-width";
const MIN_WIDTH = 320;
const MAX_RATIO = 0.78;

function applyWidth(px: number | null) {
  if (px === null) {
    document.documentElement.style.removeProperty("--right-panel-width");
  } else {
    document.documentElement.style.setProperty("--right-panel-width", `${px}px`);
  }
}

export function RightPanelGrip({ label }: { label: string }) {
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= MIN_WIDTH) applyWidth(saved);
    } catch {}
  }, []);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const startX = e.clientX;
    const panel = e.currentTarget.parentElement;
    const startW = panel ? panel.getBoundingClientRect().width : 420;
    const maxW = Math.max(MIN_WIDTH, Math.round(window.innerWidth * MAX_RATIO));
    const clamp = (clientX: number) =>
      Math.max(MIN_WIDTH, Math.min(maxW, Math.round(startW + (startX - clientX))));

    const onMove = (ev: PointerEvent) => applyWidth(clamp(ev.clientX));
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const next = clamp(ev.clientX);
      applyWidth(next);
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {}
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div
      className="absolute inset-y-0 -left-1 w-2 cursor-ew-resize z-[5] touch-none after:content-[''] after:absolute after:inset-y-0 after:left-[3px] after:w-[2px] after:bg-transparent after:transition-[background] after:duration-[140ms] hover:after:bg-[var(--grip-hover,rgba(255,255,255,0.18))] focus-visible:after:bg-[var(--grip-hover,rgba(255,255,255,0.18))] active:after:bg-[var(--grip-active,rgba(255,255,255,0.32))]"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      onPointerDown={onPointerDown}
      onDoubleClick={() => {
        applyWidth(null);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
      }}
    />
  );
}
