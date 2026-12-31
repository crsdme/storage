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
      className={
        "fixed right-5 bottom-5 z-[80] flex items-center gap-2.5 max-w-[min(360px,90vw)] py-[11px] px-3.5 rounded-xl bg-popover backdrop-blur-[14px] border shadow-[var(--ui-shadow)] text-fg " +
        (isErr ? "border-[color-mix(in_srgb,var(--ui-danger)_45%,transparent)]" : "border-edge-strong")
      }
      role={isErr ? "alert" : "status"}
      aria-live={isErr ? "assertive" : "polite"}
    >
      <Icon className={"flex-none " + (isErr ? "text-danger" : "text-accent")} />
      <div className="flex flex-col gap-0.5 min-w-0 [&_b]:text-[13px] [&_b]:font-semibold [&_small]:text-xs [&_small]:text-muted">
        <b>{toast.title}</b>
        {toast.body && <small>{toast.body}</small>}
      </div>
      {toast.onAction && toast.actionLabel && (
        <button
          type="button"
          className="min-h-0 py-1 px-2.5 text-xs rounded-[7px] bg-primary hover:bg-[var(--primary-hover)] text-primary-fg ml-auto"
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
        className="min-h-0 p-1 text-muted"
        aria-label="Close"
        onClick={onDismiss}
      >
        <X />
      </button>
    </div>
  );
}
