import { create } from "zustand";

export type ToastMessage = {
  id: number;
  title: string;
  body?: string;
  kind?: "info" | "error" | "timer";
  onAction?: () => void;
  actionLabel?: string;
};

type ToastStore = {
  toast: ToastMessage | null;
  showToast: (
    title: string,
    body?: string,
    onAction?: () => void,
    actionLabel?: string,
    kind?: ToastMessage["kind"],
  ) => void;
  dismissToast: () => void;
};

let hideTimer: number | undefined;

export const useToastStore = create<ToastStore>((set) => ({
  toast: null,
  showToast: (title, body, onAction, actionLabel, kind = "info") => {
    window.clearTimeout(hideTimer);
    set({ toast: { id: Date.now(), title, body, kind, onAction, actionLabel } });
    hideTimer = window.setTimeout(() => set({ toast: null }), 5500);
  },
  dismissToast: () => {
    window.clearTimeout(hideTimer);
    set({ toast: null });
  },
}));
