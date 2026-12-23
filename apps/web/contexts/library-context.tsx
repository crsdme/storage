import { createContext, useContext, type ReactNode } from "react";
import type { Snapshot } from "../../../packages/contracts";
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
