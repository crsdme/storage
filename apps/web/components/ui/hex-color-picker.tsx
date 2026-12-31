import { useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { COLOR_HEX_INPUT_CLS, COLOR_SWATCH_CLS, COLOR_SWATCH_EMPTY_CLS } from "./color-menu";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const HEX_RE = /^#[0-9a-f]{6}$/i;

const QUICK_SWATCHES = [
  "#000000",
  "#141418",
  "#f7f7f9",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
  "#ef4444",
  "#f59e0b",
  "#10b981",
] as const;

function hexToHsv(hex: string): [number, number, number] {
  const clean = HEX_RE.test(hex) ? hex : "#60a5fa";
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function HexColorPicker({
  value,
  ariaLabel,
  align = "start",
  onChange,
}: {
  value: string;
  ariaLabel: string;
  align?: "start" | "center" | "end";
  onChange: (hex: string) => void;
}) {
  const validHex = HEX_RE.test(value) ? value.toLowerCase() : "#60a5fa";
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<[number, number, number]>(() =>
    hexToHsv(validHex),
  );
  const [draft, setDraft] = useState(validHex);
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);

  const [h, s, v] = hsv;

  function commitHsv(next: [number, number, number]) {
    setHsv(next);
    const hex = hsvToHex(next[0], next[1], next[2]);
    setDraft(hex);
    onChange(hex);
  }

  function pickSv(clientX: number, clientY: number) {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const ns = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const nv = Math.min(1, Math.max(0, 1 - (clientY - rect.top) / rect.height));
    commitHsv([h, ns, nv]);
  }

  function pickHue(clientX: number) {
    const rect = hueRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const nh = Math.min(
      359,
      Math.max(0, Math.round(((clientX - rect.left) / rect.width) * 359)),
    );
    commitHsv([nh, s, v]);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setHsv(hexToHsv(validHex));
          setDraft(validHex);
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="ui-hex-trigger"
          aria-label={ariaLabel}
          title={ariaLabel}
        >
          <span
            className={HEX_RE.test(value) ? COLOR_SWATCH_CLS : COLOR_SWATCH_EMPTY_CLS}
            style={HEX_RE.test(value) ? { backgroundColor: validHex } : undefined}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="ui-hex-popover"
        align={align}
        sideOffset={6}
        collisionPadding={12}
      >
        <div
          ref={svRef}
          className="ui-hex-sv"
          style={{ backgroundColor: `hsl(${h} 100% 50%)` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pickSv(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) pickSv(e.clientX, e.clientY);
          }}
        >
          <span
            className="ui-hex-thumb"
            style={{
              left: `${s * 100}%`,
              top: `${(1 - v) * 100}%`,
              backgroundColor: validHex,
            }}
          />
        </div>
        <div
          ref={hueRef}
          className="ui-hex-hue"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pickHue(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) pickHue(e.clientX);
          }}
        >
          <span
            className="ui-hex-hue-thumb"
            style={{ left: `${(h / 359) * 100}%` }}
          />
        </div>
        <div className="ui-hex-swatches">
          {QUICK_SWATCHES.map((sw) => (
            <button
              key={sw}
              type="button"
              className={cn("ui-hex-swatch-btn", validHex === sw && "active")}
              style={{ backgroundColor: sw }}
              aria-label={sw}
              onClick={() => {
                setHsv(hexToHsv(sw));
                setDraft(sw);
                onChange(sw);
              }}
            />
          ))}
        </div>
        <div className="ui-hex-foot">
          <span
            className={COLOR_SWATCH_CLS}
            style={{ backgroundColor: validHex }}
          />
          <input
            type="text"
            className={COLOR_HEX_INPUT_CLS}
            maxLength={7}
            value={draft}
            onChange={(e) => {
              const raw = e.target.value.trim().toLowerCase();
              setDraft(raw);
              if (HEX_RE.test(raw)) {
                setHsv(hexToHsv(raw));
                onChange(raw);
              }
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
