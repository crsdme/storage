import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { Snapshot } from "../../../packages/contracts";
import { applyThemeToDocument } from "../lib/theme";
import { getAppTheme, getCustomTheme, saveUiState } from "../lib/ui-state";
import { useAppController, type AppController } from "./use-app-controller";

const LibraryContext = createContext<AppController | null>(null);

export function LibraryProvider({
  initial,
  children,
}: {
  initial: Snapshot;
  children: ReactNode;
}) {
  const controller = useAppController(initial);
  const graphite = controller.prefs.graphite;
  const serverTheme = controller.db.appTheme;
  const serverListMeta = controller.db.sidebarConfig?.listMeta;

  useEffect(() => {
    if (serverTheme) {
      saveUiState({
        ...(serverTheme.preset ? { theme: serverTheme.preset } : {}),
        customTheme: serverTheme.custom,
      });
    }
    const sync = () => {
      applyThemeToDocument(getAppTheme(graphite), getCustomTheme());
    };
    sync();
    window.addEventListener("storage:theme", sync);
    return () => window.removeEventListener("storage:theme", sync);
  }, [graphite, serverTheme]);

  useEffect(() => {
    if (serverListMeta !== undefined) {
      saveUiState({ listMeta: serverListMeta });
      window.dispatchEvent(new CustomEvent("storage:list-meta"));
    }
  }, [serverListMeta]);
  return (
    <LibraryContext.Provider value={controller}>
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): AppController {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw Error("useLibrary must be used within LibraryProvider");
  return ctx;
}
