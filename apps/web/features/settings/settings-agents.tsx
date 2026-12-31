import { Folder as FolderIcon, Inbox } from "lucide-react";
import type {
  AgentAccess,
  AgentAccessMap,
  Folder,
  Language,
} from "../../../../packages/contracts";
import { Choice } from "../../components/inputs";
import { PROP_ROW_CLS } from "../../components/ui";
import { useLibrary } from "../../contexts/library-context";
import { live } from "../../lib/api";
import { getMessages } from "../../locales";

type TreeRow = {
  id: string;
  name: string;
  parent: string | null;
  depth: number;
};

function buildRows(
  folders: Folder[],
  inboxName: string,
  lang: Language,
): TreeRow[] {
  const byParent = new Map<string | null, Folder[]>();
  const existing = new Set(folders.map((f) => f[0]));
  for (const folder of folders) {
    const parent = folder[2] && existing.has(folder[2]) ? folder[2] : null;
    const list = byParent.get(parent) ?? [];
    list.push(folder);
    byParent.set(parent, list);
  }
  const sort = (list: Folder[]) =>
    list.slice().sort((a, b) => a[1].localeCompare(b[1], lang));
  const out: TreeRow[] = [
    { id: "inbox", name: inboxName, parent: null, depth: 0 },
  ];
  const visit = (parent: string | null, depth: number) => {
    for (const [id, name] of sort(byParent.get(parent) ?? [])) {
      out.push({ id, name, parent, depth });
      visit(id, depth + 1);
    }
  };
  visit(null, 0);
  return out;
}

function effectiveAccess(
  parents: Map<string, string | null>,
  rules: AgentAccessMap,
  folderId: string | null,
): AgentAccess {
  if (!folderId) return "write";
  if (folderId === "inbox") return rules.inbox ?? "write";
  const seen = new Set<string>();
  let cur: string | null = folderId;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const direct = rules[cur];
    if (direct) return direct;
    cur = parents.get(cur) ?? null;
  }
  return "write";
}

export function SettingsAgents({
  lang,
  busy,
}: {
  lang: Language;
  busy: boolean;
}) {
  const { db, change, save } = useLibrary();
  const m = getMessages(lang);
  const rules = db.agentAccess ?? {};
  const rows = buildRows(db.folders, m.inbox, lang);
  const parents = new Map(rows.map((r) => [r.id, r.parent]));
  const accessLabel: Record<AgentAccess, string> = {
    write: m.agentAccessWrite,
    review: m.agentAccessReview,
    read: m.agentAccessRead,
    none: m.agentAccessNone,
  };

  async function update(folder: string, access: AgentAccess | "inherit") {
    if (live) {
      await change("agentAccess", { folder, access });
      return;
    }
    const next: AgentAccessMap = { ...rules };
    const hasParent = folder !== "inbox" && !!parents.get(folder);
    if (access === "inherit" || (!hasParent && access === "write")) {
      delete next[folder];
    } else {
      next[folder] = access;
    }
    save({ ...db, agentAccess: next });
  }

  return (
    <>
      <small>{m.agentsHint}</small>
      {rows.map((row) => {
        const direct = rules[row.id];
        const inherited = effectiveAccess(parents, rules, row.parent);
        const value = row.parent ? (direct ?? "inherit") : (direct ?? "write");
        const options: [string, string][] = [
          ...(row.parent
            ? ([
                [
                  "inherit",
                  `${m.agentAccessInherit} (${accessLabel[inherited]})`,
                ],
              ] as [string, string][])
            : []),
          ["write", m.agentAccessWrite],
          ["review", m.agentAccessReview],
          ["read", m.agentAccessRead],
          ["none", m.agentAccessNone],
        ];
        return (
          <div className={PROP_ROW_CLS} key={row.id} data-agent-folder={row.id}>
            <span style={row.depth ? { paddingLeft: row.depth * 16 } : undefined}>
              {row.id === "inbox" ? <Inbox /> : <FolderIcon />}
              {row.name}
            </span>
            <Choice
              label={row.name}
              value={value}
              options={options}
              change={(next) => {
                if (busy) return;
                void update(row.id, next as AgentAccess | "inherit");
              }}
            />
          </div>
        );
      })}
    </>
  );
}
