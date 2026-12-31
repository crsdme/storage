import React, { useCallback, useEffect, useRef, useState } from "react";
import type { PanelWidths, UpdateStatus } from "../../../packages/contracts";

export function useDesktop() {
  const [release, setRelease] = useState<UpdateStatus>();
  const [checking, setChecking] = useState(false);
  const checkUpdate = useCallback(async () => {
    setChecking(true);
    try {
      setRelease(await window.storageDesktop!.checkUpdate());
    } catch {
      setRelease((old) => ({ current: old?.current || "", failed: true }));
    } finally {
      setChecking(false);
    }
  }, []);
  const [settings, update] =
    useState<
      Awaited<ReturnType<NonNullable<Window["storageDesktop"]>["readSettings"]>>
    >();
  useEffect(() => {
    window.storageDesktop?.readSettings().then(update);
  }, []);
  const [widths, resize] = useState<PanelWidths>({});
  useEffect(() => {
    if (!settings?.packaged) return;
    void checkUpdate();
    const timer = setInterval(checkUpdate, 30 * 60 * 1000);
    return () => clearInterval(timer);
  }, [settings?.packaged, checkUpdate]);
  useEffect(() => {
    if (settings) resize(settings.widths);
  }, [settings?.widths]);
  const setLogin = async (enabled: boolean) => {
    const login = await window.storageDesktop?.setLogin(enabled);
    if (settings && typeof login === "boolean") update({ ...settings, login });
  };
  const setQuickCapture = async (
    patch: boolean | { enabled?: boolean; accelerator?: string },
  ) => {
    const quickCapture =
      await window.storageDesktop?.setQuickCapture(patch);
    if (quickCapture) update((cur) => cur && { ...cur, quickCapture });
  };
  const chooseWorkspace = async (reset: boolean) => {
    const workspace = await window.storageDesktop!.chooseWorkspace(reset);
    update((current) => current && { ...current, workspace });
  };
  const chooseFileExportDir = async (reset: boolean) => {
    const fileExportDir =
      await window.storageDesktop!.chooseFileExportDir(reset);
    update((current) => current && { ...current, fileExportDir });
  };
  const chooseAutoBackupDir = async (reset: boolean) => {
    const autoBackup =
      await window.storageDesktop!.chooseAutoBackupDir(reset);
    update((current) => current && { ...current, autoBackup });
    return autoBackup;
  };
  const setAutoBackup = async (patch: {
    enabled?: boolean;
    intervalHours?: number;
    keep?: number;
  }) => {
    const autoBackup = await window.storageDesktop!.setAutoBackup(patch);
    update((current) => current && { ...current, autoBackup });
    return autoBackup;
  };
  const runAutoBackupNow = async () => {
    const autoBackup = await window.storageDesktop!.runAutoBackupNow();
    update((current) => current && { ...current, autoBackup });
    return autoBackup;
  };
  return {
    settings,
    widths,
    resize,
    setLogin,
    setQuickCapture,
    chooseWorkspace,
    chooseFileExportDir,
    chooseAutoBackupDir,
    setAutoBackup,
    runAutoBackupNow,
    release,
    checking,
    checkUpdate,
  };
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
      className={
        "grip " +
        side +
        " absolute top-[var(--bar-height,40px)] bottom-0 w-2 z-[4] cursor-ew-resize touch-none [-webkit-app-region:no-drag] outline-none hover:bg-[linear-gradient(90deg,transparent_3px,#ffffff2a_3px_5px,transparent_5px)] focus-visible:bg-[linear-gradient(90deg,transparent_3px,#ffffff2a_3px_5px,transparent_5px)] active:bg-[linear-gradient(90deg,transparent_3px,#ffffff44_3px_5px,transparent_5px)] " +
        (side === "right" ? "-left-1" : "-right-1")
      }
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
