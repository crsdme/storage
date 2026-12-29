import { AlertCircle, CheckCircle2, Timer, X } from "lucide-react";
import { useToastStore, type ToastMessage } from "../stores/toast-store";

export type { ToastMessage };

export function useToast() {
  return useToastStore();
}

export function GlobalToast() {
  const toast = useToastStore((s) => s.toast);
  const dismissToast = useToastStore((s) => s.dismissToast);
  return <AppToast toast={toast} onDismiss={dismissToast} />;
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
