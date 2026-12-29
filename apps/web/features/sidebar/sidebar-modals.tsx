import { FolderOpen, Globe, X } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import type {
  SidebarGroup,
  SidebarLink,
  SidebarLinkKind,
} from "../../../../packages/contracts";
import { ListMetaPicker } from "../../components/list-meta-picker";

export function SectionEditorModal({
  ru,
  initial,
  onSave,
  onClose,
}: {
  ru: boolean;
  initial?: SidebarGroup;
  onSave: (patch: { name: string; icon?: string; color?: string }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "folder");
  const [color, setColor] = useState(initial?.color ?? "");
  const [closing, setClosing] = useState(false);

  function dismiss() {
    if (closing) return;
    if (document.querySelector("main.motionless")) {
      onClose();
      return;
    }
    setClosing(true);
    window.setTimeout(onClose, 130);
  }

  return createPortal(
    <div
      className={"folderModalBackdrop" + (closing ? " closing" : "")}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          dismiss();
        }
      }}
    >
      <div
        className="folderModalDialog"
        role="dialog"
        aria-modal
        aria-label={
          initial
            ? ru
              ? "Редактировать секцию"
              : "Edit section"
            : ru
              ? "Новая секция"
              : "New section"
        }
      >
        <header>
          <b>
            {initial
              ? ru
                ? "Редактировать секцию"
                : "Edit section"
              : ru
                ? "Новая секция"
                : "New section"}
          </b>
          <button type="button" onClick={dismiss}>
            <X />
          </button>
        </header>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onSave({ name: name.trim(), icon, color: color || undefined });
            dismiss();
          }}
        >
          <input
            autoFocus
            className="smartListNameInput"
            maxLength={80}
            value={name}
            placeholder={ru ? "Название секции (например: Проекты)" : "Section name (e.g. Projects)"}
            onChange={(e) => setName(e.target.value)}
          />
          <ListMetaPicker
            ru={ru}
            icon={icon}
            color={color}
            onIcon={setIcon}
            onColor={setColor}
          />
          <div className="actions">
            <button type="button" onClick={dismiss}>
              {ru ? "Отмена" : "Cancel"}
            </button>
            <button type="submit" className="primary" disabled={!name.trim()}>
              {ru ? "Сохранить" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export function LinkEditorModal({
  ru,
  initial,
  onSave,
  onClose,
}: {
  ru: boolean;
  initial?: SidebarLink;
  onSave: (patch: Omit<SidebarLink, "id">) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<SidebarLinkKind>(initial?.kind ?? "url");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [target, setTarget] = useState(initial?.target ?? "");
  const [icon, setIcon] = useState(
    initial?.icon ?? (kind === "path" ? "folder-open" : "globe"),
  );
  const [color, setColor] = useState(initial?.color ?? "");
  const [closing, setClosing] = useState(false);

  function dismiss() {
    if (closing) return;
    if (document.querySelector("main.motionless")) {
      onClose();
      return;
    }
    setClosing(true);
    window.setTimeout(onClose, 130);
  }

  async function browse(pick: "folder" | "file") {
    const picked = await window.storageDesktop?.chooseLocalPath?.(pick);
    if (!picked) return;
    setTarget(picked);
    if (!label.trim()) {
      const base = picked.split(/[\\/]/).filter(Boolean).pop();
      if (base) setLabel(base);
    }
  }

  const valid = !!label.trim() && !!target.trim();

  return createPortal(
    <div
      className={"folderModalBackdrop" + (closing ? " closing" : "")}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          dismiss();
        }
      }}
    >
      <div
        className="folderModalDialog"
        role="dialog"
        aria-modal
        aria-label={
          initial
            ? ru
              ? "Редактировать ссылку"
              : "Edit link"
            : ru
              ? "Новая ссылка"
              : "New link"
        }
      >
        <header>
          <b>
            {initial
              ? ru
                ? "Редактировать ссылку"
                : "Edit link"
              : ru
                ? "Новая ссылка"
                : "New link"}
          </b>
          <button type="button" onClick={dismiss}>
            <X />
          </button>
        </header>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            onSave({
              kind,
              label: label.trim(),
              target: target.trim(),
              icon,
              color: color || undefined,
            });
            dismiss();
          }}
        >
          <div className="sidebarKindSwitch" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={kind === "url"}
              className={kind === "url" ? "active" : ""}
              onClick={() => {
                setKind("url");
                if (icon === "folder-open") setIcon("globe");
              }}
            >
              <Globe />
              {ru ? "Веб-ссылка" : "Web URL"}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "path"}
              className={kind === "path" ? "active" : ""}
              onClick={() => {
                setKind("path");
                if (icon === "globe") setIcon("folder-open");
              }}
            >
              <FolderOpen />
              {ru ? "Папка / файл" : "Local folder / file"}
            </button>
          </div>
          <input
            autoFocus
            className="smartListNameInput"
            maxLength={120}
            value={label}
            placeholder={
              kind === "url"
                ? ru
                  ? "Название (например: GitHub)"
                  : "Label (e.g. GitHub)"
                : ru
                  ? "Название (например: Рабочий проект)"
                  : "Label (e.g. Work project)"
            }
            onChange={(e) => setLabel(e.target.value)}
          />
          <div className="sidebarPathRow">
            <input
              className="smartListNameInput"
              maxLength={2000}
              value={target}
              placeholder={kind === "url" ? "https://..." : "C:\\Users\\..."}
              onChange={(e) => setTarget(e.target.value)}
            />
            {kind === "path" && window.storageDesktop?.chooseLocalPath && (
              <>
                <button
                  type="button"
                  className="sidebarBrowseBtn"
                  onClick={() => void browse("folder")}
                >
                  {ru ? "Папка" : "Folder"}
                </button>
                <button
                  type="button"
                  className="sidebarBrowseBtn"
                  onClick={() => void browse("file")}
                >
                  {ru ? "Файл" : "File"}
                </button>
              </>
            )}
          </div>
          <ListMetaPicker
            ru={ru}
            icon={icon}
            color={color}
            onIcon={setIcon}
            onColor={setColor}
          />
          <div className="actions">
            <button type="button" onClick={dismiss}>
              {ru ? "Отмена" : "Cancel"}
            </button>
            <button type="submit" className="primary" disabled={!valid}>
              {ru ? "Сохранить" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export function SeparatorEditorModal({
  ru,
  initialLabel,
  onSave,
  onClose,
}: {
  ru: boolean;
  initialLabel?: string;
  onSave: (label: string) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(initialLabel ?? "");
  const [closing, setClosing] = useState(false);

  function dismiss() {
    if (closing) return;
    if (document.querySelector("main.motionless")) {
      onClose();
      return;
    }
    setClosing(true);
    window.setTimeout(onClose, 130);
  }

  return createPortal(
    <div
      className={"folderModalBackdrop" + (closing ? " closing" : "")}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          dismiss();
        }
      }}
    >
      <div
        className="folderModalDialog"
        role="dialog"
        aria-modal
        aria-label={ru ? "Разделитель" : "Separator"}
      >
        <header>
          <b>
            {initialLabel !== undefined
              ? ru
                ? "Редактировать разделитель"
                : "Edit separator"
              : ru
                ? "Новый разделитель"
                : "New separator"}
          </b>
          <button type="button" onClick={dismiss}>
            <X />
          </button>
        </header>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(label.trim());
            dismiss();
          }}
        >
          <input
            autoFocus
            className="smartListNameInput"
            maxLength={80}
            value={label}
            placeholder={
              ru
                ? "Заголовок (или оставь пустым для линии)"
                : "Label (or leave empty for a line)"
            }
            onChange={(e) => setLabel(e.target.value)}
          />
          <div className="actions">
            <button type="button" onClick={dismiss}>
              {ru ? "Отмена" : "Cancel"}
            </button>
            <button type="submit" className="primary">
              {ru ? "Сохранить" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
