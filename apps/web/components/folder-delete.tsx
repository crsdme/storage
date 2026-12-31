import { AlertTriangle, Trash2 } from "lucide-react";
import type { Language } from "../../../packages/contracts";
import { getMessages, t } from "../locales";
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

export function FolderDelete({
  lang,
  path,
  issue,
  busy,
  close,
  remove,
}: {
  lang: Language;
  path: string;
  issue: string;
  busy: boolean;
  close: () => void;
  remove: () => void;
}) {
  const ru = lang === "ru";
  const m = getMessages(lang);
  const label = m.deleteList;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent
        className="folderDelete max-w-[400px]"
        hideClose
        aria-label={label}
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-[var(--ui-danger)]" />
            <span>{label}</span>
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-3">
          <DialogDescription>
            {t(ru, "deleteListConfirm", { name: path })}
          </DialogDescription>
          {issue && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[var(--ui-danger)]/30 bg-[var(--ui-danger-soft)] px-3 py-2 text-[12.5px] text-[var(--ui-danger)]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{issue}</span>
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button autoFocus variant="ghost" disabled={busy} onClick={close}>
            {m.cancel}
          </Button>
          <Button variant="danger" disabled={busy || !!issue} onClick={remove}>
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
