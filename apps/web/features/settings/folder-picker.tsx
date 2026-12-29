import { useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Folder, Search } from "lucide-react";
import type { FileLayout } from "../../../../packages/contracts";

type FileFolder = FileLayout["folders"][number];

type TreeNode = { id: string; name: string; path: string; depth: number };

function buildTree(folders: FileFolder[]): TreeNode[] {
  const byParent = new Map<string, FileFolder[]>();
  for (const f of folders) {
    const p = f.parent ?? "";
    const list = byParent.get(p) ?? [];
    list.push(f);
    byParent.set(p, list);
  }
  for (const list of byParent.values())
    list.sort((a, b) => a.name.localeCompare(b.name));
  const out: TreeNode[] = [];
  const walk = (parent: string, depth: number, prefix: string) => {
    for (const f of byParent.get(parent) ?? []) {
      const path = prefix ? `${prefix} / ${f.name}` : f.name;
      out.push({ id: f.id, name: f.name, path, depth });
      walk(f.id, depth + 1, path);
    }
  };
  walk("", 0, "");
  return out;
}

export function FolderPicker({
  folders,
  value,
  ru,
  onChange,
}: {
  folders: FileFolder[];
  value: string;
  ru: boolean;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const tree = useMemo(() => buildTree(folders), [folders]);
  const rootLabel = ru ? "Мои файлы (корень)" : "My files (root)";
  const selected = tree.find((n) => n.id === value);
  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return tree;
    return tree.filter((n) => n.path.toLowerCase().includes(q));
  }, [tree, q]);

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger type="button" className="choice folderPickerTrigger">
        <span className="folderPickerLabel">
          <Folder />
          {selected ? selected.path : rootLabel}
        </span>
        <ChevronDown />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="folderPickerMenu"
          align="end"
          sideOffset={6}
          collisionPadding={12}
        >
          <div className="folderPickerSearch">
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ru ? "Поиск папки…" : "Search folders…"}
              autoFocus
            />
          </div>
          <div className="folderPickerList">
            {(!q || rootLabel.toLowerCase().includes(q)) && (
              <button
                type="button"
                className={"folderPickerItem" + (!selected ? " active" : "")}
                onClick={() => pick("")}
              >
                <Folder />
                <span>{rootLabel}</span>
                {!selected && <Check className="folderPickerCheck" />}
              </button>
            )}
            {filtered.map((node) => (
              <button
                key={node.id}
                type="button"
                className={
                  "folderPickerItem" + (value === node.id ? " active" : "")
                }
                style={{ paddingLeft: q ? 10 : 10 + (node.depth + 1) * 14 }}
                title={node.path}
                onClick={() => pick(node.id)}
              >
                <Folder />
                <span>{q ? node.path : node.name}</span>
                {value === node.id && <Check className="folderPickerCheck" />}
              </button>
            ))}
            {q && !filtered.length && !rootLabel.toLowerCase().includes(q) && (
              <small className="folderPickerEmpty">
                {ru ? "Папки не найдены" : "No folders found"}
              </small>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
