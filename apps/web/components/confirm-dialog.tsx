import { msg } from "../locales";
import { useLayoutEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";

export type Confirmation = {
  title: string;
  action: string;
  message?: string;
  trash?: boolean;
  accept: () => void | Promise<void>;
};

export function ConfirmDialog({
  request,
  ru,
  close,
}: {
  request: Confirmation;
  ru: boolean;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function accept() {
    if (busy) return;
    wait(true);
    try {
      await request.accept();
      close();
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="confirmDialog"
      aria-labelledby="confirmTitle"
      aria-describedby={request.message ? "confirmText" : undefined}
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id="confirmTitle">{request.title}</h2>
      {request.message && <p id="confirmText">{request.message}</p>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button disabled={busy} onClick={close}>
          {msg(ru).cancel}
        </button>
        <button className="confirmAction" disabled={busy} onClick={accept}>
          {request.trash && <Trash2 />}
          {request.action}
        </button>
      </footer>
    </dialog>
  );
}
