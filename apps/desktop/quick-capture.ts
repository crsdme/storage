import { app, globalShortcut } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type QuickCaptureConfig = {
  enabled: boolean;
  accelerator: string;
  registered: boolean;
};

const defaultAccelerator = "CommandOrControl+Alt+N";

function configPath() {
  return join(app.getPath("userData"), "quick-capture.json");
}

function loadStored(): { enabled: boolean; accelerator: string } {
  try {
    const raw = JSON.parse(readFileSync(configPath(), "utf8"));
    return {
      enabled: raw.enabled !== false,
      accelerator:
        typeof raw.accelerator === "string" && raw.accelerator.trim()
          ? raw.accelerator.trim()
          : defaultAccelerator,
    };
  } catch {
    return { enabled: true, accelerator: defaultAccelerator };
  }
}

function saveStored(data: { enabled: boolean; accelerator: string }) {
  try {
    writeFileSync(configPath(), JSON.stringify(data));
  } catch {}
}

export function createQuickCapture(onTrigger: () => void, headless: boolean) {
  let stored = loadStored();
  let registered = false;

  function apply() {
    globalShortcut.unregisterAll();
    registered = false;
    if (!stored.enabled || headless) return;
    try {
      registered = globalShortcut.register(stored.accelerator, onTrigger);
    } catch {
      registered = false;
    }
  }

  function status(): QuickCaptureConfig {
    return {
      enabled: stored.enabled,
      accelerator: stored.accelerator,
      registered,
    };
  }

  function setEnabled(enabled: boolean): QuickCaptureConfig {
    stored = { ...stored, enabled };
    saveStored(stored);
    apply();
    return status();
  }

  function update(patch: {
    enabled?: boolean;
    accelerator?: string;
  }): QuickCaptureConfig {
    const nextAccel =
      typeof patch.accelerator === "string" && patch.accelerator.trim()
        ? patch.accelerator.trim()
        : stored.accelerator;
    stored = {
      enabled:
        typeof patch.enabled === "boolean" ? patch.enabled : stored.enabled,
      accelerator: nextAccel,
    };
    saveStored(stored);
    apply();
    return status();
  }

  function dispose() {
    globalShortcut.unregisterAll();
    registered = false;
  }

  apply();
  return { status, setEnabled, update, dispose };
}
