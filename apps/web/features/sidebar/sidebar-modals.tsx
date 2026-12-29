import { FolderOpen, Globe } from "lucide-react";
import { useState } from "react";
import type {
  SidebarGroup,
  SidebarLink,
  SidebarLinkKind,
} from "../../../../packages/contracts";
import { msg } from "../../locales";
import { ListMetaPicker } from "../../components/list-meta-picker";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
} from "../../components/ui";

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
  const m = msg(ru);
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "folder");
  const [color, setColor] = useState(initial?.color ?? "");
  const title = initial ? m.sidebarEditSection : m.sidebarNewSection;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={m.close} aria-label={title}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onSave({ name: name.trim(), icon, color: color || undefined });
            onClose();
          }}
        >
          <DialogBody>
            <Input
              autoFocus
              maxLength={80}
              value={name}
              placeholder={m.sidebarSectionNameEG}
              onChange={(e) => setName(e.target.value)}
            />
            <ListMetaPicker
              ru={ru}
              icon={icon}
              color={color}
              onIcon={setIcon}
              onColor={setColor}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {m.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={!name.trim()}>
              {m.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
  const m = msg(ru);
  const [kind, setKind] = useState<SidebarLinkKind>(initial?.kind ?? "url");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [target, setTarget] = useState(initial?.target ?? "");
  const [icon, setIcon] = useState(
    initial?.icon ?? (kind === "path" ? "folder-open" : "globe"),
  );
  const [color, setColor] = useState(initial?.color ?? "");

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
  const title = initial ? m.sidebarEditLink : m.sidebarNewLink;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={m.close} aria-label={title}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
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
            onClose();
          }}
        >
          <DialogBody>
            <Tabs
              value={kind}
              onValueChange={(v) => {
                const next = v as SidebarLinkKind;
                setKind(next);
                if (next === "url" && icon === "folder-open") setIcon("globe");
                if (next === "path" && icon === "globe") setIcon("folder-open");
              }}
            >
              <TabsList className="w-full grid grid-cols-2">
                <TabsTrigger value="url" className="gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  {m.sidebarWebUrl}
                </TabsTrigger>
                <TabsTrigger value="path" className="gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5" />
                  {m.sidebarLocalFolderFile}
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <Input
              autoFocus
              maxLength={120}
              value={label}
              placeholder={
                kind === "url" ? m.sidebarLabelEGGithub : m.sidebarLabelEGWork
              }
              onChange={(e) => setLabel(e.target.value)}
            />
            <div className="flex items-center gap-2">
              <Input
                maxLength={2000}
                value={target}
                placeholder={kind === "url" ? "https://..." : "C:\\Users\\..."}
                onChange={(e) => setTarget(e.target.value)}
              />
              {kind === "path" && window.storageDesktop?.chooseLocalPath && (
                <>
                  <Button size="sm" onClick={() => void browse("folder")}>
                    {m.sidebarFolder}
                  </Button>
                  <Button size="sm" onClick={() => void browse("file")}>
                    {m.file}
                  </Button>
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
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {m.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={!valid}>
              {m.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
  const m = msg(ru);
  const [label, setLabel] = useState(initialLabel ?? "");
  const title =
    initialLabel !== undefined ? m.sidebarEditSeparator : m.sidebarNewSeparator;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={m.close} aria-label={m.sidebarSeparator}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave(label.trim());
            onClose();
          }}
        >
          <DialogBody>
            <Input
              autoFocus
              maxLength={80}
              value={label}
              placeholder={m.sidebarLabelOrLeaveEmpty}
              onChange={(e) => setLabel(e.target.value)}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {m.cancel}
            </Button>
            <Button type="submit" variant="primary">
              {m.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
