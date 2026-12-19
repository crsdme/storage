import React, { useEffect, useRef, useState } from "react";
import type { PanelWidths } from "../../packages/contracts";

export function useDesktop() {
  const [settings, update] =
    useState<
      Awaited<ReturnType<NonNullable<Window["storageDesktop"]>["readSettings"]>>
    >();
  useEffect(() => {
    window.storageDesktop?.readSettings().then(update);
  }, []);
  const [widths, resize] = useState<PanelWidths>({});
  useEffect(() => {
    if (settings) resize(settings.widths);
  }, [settings?.widths]);
  const setLogin = async (enabled: boolean) => {
    const login = await window.storageDesktop?.setLogin(enabled);
    if (settings && typeof login === "boolean") update({ ...settings, login });
  };
  return { settings, widths, resize, setLogin };
}

type Side = keyof PanelWidths;
export function Grip({
  side,
  resize,
  label,
}: {
  side: Side;
  resize: React.Dispatch<React.SetStateAction<PanelWidths>>;
  label: string;
}) {
  const min = side === "left" ? 190 : 270,
    max = side === "left" ? 390 : 540;
  const initial = useRef({ x: 0, width: 0 });
  const sign = side === "left" ? 1 : -1;
  function adjust(value: number | null, persist = true) {
    const width =
      value === null
        ? undefined
        : Math.max(min, Math.min(max, Math.round(value)));
    resize((w) => ({ ...w, [side]: width }));
    if (persist) window.storageDesktop?.resize(side, width ?? null);
  }
  return (
    <div
      className={"grip " + side}
      tabIndex={0}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title={label}
      onDoubleClick={() => adjust(null)}
      onKeyDown={(e) => {
        if (e.key === "Home") adjust(null);
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          adjust(
            e.currentTarget.parentElement!.offsetWidth +
              sign * (e.key === "ArrowRight" ? 12 : -12),
          );
        }
      }}
      onPointerDown={(e) => {
        initial.current = {
          x: e.clientX,
          width: e.currentTarget.parentElement!.offsetWidth,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          adjust(
            initial.current.width + sign * (e.clientX - initial.current.x),
            false,
          );
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
          adjust(
            initial.current.width + sign * (e.clientX - initial.current.x),
          );
        }
      }}
    />
  );
}
