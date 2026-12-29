import { useState } from "react";
import { Trash2 } from "lucide-react";
import { msg } from "../locales";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui";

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
  const m = msg(ru);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");

  async function accept() {
    if (busy) return;
    wait(true);
    try {
      await request.accept();
      close();
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      wait(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent
        className="confirmDialog max-w-[400px]"
        hideClose
        onKeyDown={(e) => e.stopPropagation()}
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{request.title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          {request.message && (
            <DialogDescription>{request.message}</DialogDescription>
          )}
          {error && (
            <p role="alert" className="text-[12.5px] text-[var(--ui-danger)]">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={close}>
            {m.cancel}
          </Button>
          <Button
            variant={request.trash ? "danger" : "primary"}
            disabled={busy}
            onClick={accept}
          >
            {request.trash && <Trash2 />}
            {request.action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
