import type { Language } from "../../../packages/contracts";
import { getMessages } from "../locales";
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
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{path}</DialogDescription>
          {issue && (
            <p role="alert" className="text-[12.5px] text-[var(--ui-danger)]">
              {issue}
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
