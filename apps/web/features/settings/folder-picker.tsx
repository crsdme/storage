import { msg } from "../../locales";
import { useMemo, useState } from "react";
import {
  CHOICE_TRIGGER_CLS,
  PICKER_CHECK_CLS,
  PICKER_EMPTY_CLS,
  PICKER_ITEM_CLS,
  PICKER_LABEL_CLS,
  PICKER_LIST_CLS,
  PICKER_MENU_CLS,
  PICKER_SEARCH_CLS,
  PICKER_TRIGGER_CLS,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui";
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
  const rootLabel = msg(ru).settingsMyFilesRoot;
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
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger type="button" className={`${CHOICE_TRIGGER_CLS} ${PICKER_TRIGGER_CLS}`}>
        <span className={PICKER_LABEL_CLS}>
          <Folder />
          {selected ? selected.path : rootLabel}
        </span>
        <ChevronDown />
      </PopoverTrigger>
      <PopoverContent
          className={PICKER_MENU_CLS}
          align="end"
          sideOffset={6}
          collisionPadding={12}
        >
          <div className={PICKER_SEARCH_CLS}>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={msg(ru).settingsSearchFolders}
              autoFocus
            />
          </div>
          <div className={PICKER_LIST_CLS}>
            {(!q || rootLabel.toLowerCase().includes(q)) && (
              <button
                type="button"
                className={PICKER_ITEM_CLS + (!selected ? " active" : "")}
                onClick={() => pick("")}
              >
                <Folder />
                <span>{rootLabel}</span>
                {!selected && <Check className={PICKER_CHECK_CLS} />}
              </button>
            )}
            {filtered.map((node) => (
              <button
                key={node.id}
                type="button"
                className={
                  PICKER_ITEM_CLS + (value === node.id ? " active" : "")
                }
                style={{ paddingLeft: q ? 10 : 10 + (node.depth + 1) * 14 }}
                title={node.path}
                onClick={() => pick(node.id)}
              >
                <Folder />
                <span>{q ? node.path : node.name}</span>
                {value === node.id && <Check className={PICKER_CHECK_CLS} />}
              </button>
            ))}
            {q && !filtered.length && !rootLabel.toLowerCase().includes(q) && (
              <small className={PICKER_EMPTY_CLS}>
                {msg(ru).settingsNoFoldersFound}
              </small>
            )}
          </div>
      </PopoverContent>
    </Popover>
  );
}
