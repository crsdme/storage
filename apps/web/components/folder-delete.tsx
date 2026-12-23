import { useLayoutEffect, useRef } from "react";
import { words } from "../lib/data";
import type { Language } from "../../../packages/contracts";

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
  const ref = useRef<HTMLDialogElement>(null);
  const label = lang === "ru" ? "Удалить папку" : "Delete folder";
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="folderDelete"
      aria-label={label}
      aria-describedby="folder-delete-path"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2>{label}</h2>
      <p id="folder-delete-path">{path}</p>
      {issue && <p role="alert">{issue}</p>}
      <footer>
        <button autoFocus disabled={busy} onClick={close}>
          {words[lang][26]}
        </button>
        <button disabled={busy || !!issue} onClick={remove}>
          {label}
        </button>
      </footer>
    </dialog>
  );
}
