import { useCallback, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Timer, X } from "lucide-react";

export type ToastMessage = {
  id: number;
  title: string;
  body?: string;
  kind?: "info" | "error" | "timer";
  onAction?: () => void;
  actionLabel?: string;
};

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showToast = useCallback(
    (
      title: string,
      body?: string,
      onAction?: () => void,
      actionLabel?: string,
      kind: ToastMessage["kind"] = "info",
    ) => {
      clearTimeout(timer.current);
      setToast({ id: Date.now(), title, body, kind, onAction, actionLabel });
      timer.current = window.setTimeout(() => setToast(null), 5500);
    },
    [],
  );
  const dismissToast = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);
  return { toast, showToast, dismissToast };
}

export function AppToast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const isErr = toast.kind === "error";
  const Icon = isErr
    ? AlertCircle
    : toast.kind === "timer"
      ? Timer
      : CheckCircle2;
  return (
    <div
      className={"appToast" + (isErr ? " appToastError" : "")}
      role={isErr ? "alert" : "status"}
      aria-live={isErr ? "assertive" : "polite"}
    >
      <Icon className="appToastIcon" />
      <div className="appToastText">
        <b>{toast.title}</b>
        {toast.body && <small>{toast.body}</small>}
      </div>
      {toast.onAction && toast.actionLabel && (
        <button
          type="button"
          className="appToastAction"
          onClick={() => {
            toast.onAction?.();
            onDismiss();
          }}
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        type="button"
        className="appToastClose"
        aria-label="Close"
        onClick={onDismiss}
      >
        <X />
      </button>
    </div>
  );
}
