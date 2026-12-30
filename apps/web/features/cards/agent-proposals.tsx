import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Folder,
  Paperclip,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type {
  AgentDecision,
  AgentProposal,
  Language,
  Snapshot,
} from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { api } from "../../lib/api";
import { getMessages } from "../../locales";

export function AgentProposals({
  folderIndex,
  live,
  lang,
  author,
  when,
}: {
  folderIndex: Map<string, Snapshot["folders"][number]>;
  live: boolean;
  lang: Language;
  author: (name: string) => string;
  when: (time?: number) => string;
}) {
  const { db, change } = useLibrary();
  const m = getMessages(lang);
  const count = db.pendingProposals ?? 0;
  const [list, setList] = useState<AgentProposal[]>([]);
  const [decisions, setDecisions] = useState<AgentDecision[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [acting, setActing] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!live) {
      setList([]);
      setDecisions([]);
      return;
    }
    let cancelled = false;
    if (count > 0) {
      void api("proposals", {})
        .then((rows) => {
          if (!cancelled) setList(rows);
        })
        .catch(() => {});
    } else {
      setList([]);
    }
    void api("decisions", { limit: 25 })
      .then((rows) => {
        if (!cancelled) setDecisions(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [live, count, db.rev, reloadKey]);

  if (!live || (!list.length && !decisions.length)) return null;

  const opLabel = (op: AgentProposal["op"], kind?: "note" | "task") => {
    if (op === "attach") return m.agentProposalAttach;
    if (op === "import") return m.agentProposalImport;
    if (op === "updateProps") return m.agentProposalUpdateProps;
    return kind === "task" ? m.agentProposalAddTask : m.agentProposalAddNote;
  };

  const folderLabel = (key: string) =>
    key === "inbox" ? m.inbox : folderIndex.get(key)?.[1] || m.inbox;

  async function decide(proposalId: string, approve: boolean) {
    if (acting) return;
    setActing(proposalId);
    const note = notes[proposalId]?.trim() || undefined;
    try {
      const ok = approve
        ? await change("approveProposal", { id: proposalId, note })
        : await change("rejectProposal", { id: proposalId, note });
      if (ok) {
        setList((prev) => prev.filter((item) => item.id !== proposalId));
        setNotes((prev) => {
          const next = { ...prev };
          delete next[proposalId];
          return next;
        });
        setReloadKey((k) => k + 1);
      }
    } finally {
      setActing(null);
    }
  }

  return (
    <>
      {list.length > 0 && (
        <section
          className="mb-[18px] flex flex-col gap-2"
          aria-label={m.agentProposalsHeading}
        >
          <div className="flex items-center gap-[7px] text-fg">
            <Sparkles className="w-[15px] h-[15px] text-accent" />
            <h3 className="m-0 text-[13px] font-semibold">{m.agentProposalsHeading}</h3>
            <span className="px-[7px] py-px rounded-full bg-accent-soft text-accent text-[11px] font-semibold">{list.length}</span>
          </div>
          <div className="flex flex-col gap-2">
            {list.map((p) => {
              const busy = acting === p.id;
              return (
                <div
                  className="flex items-start justify-between gap-3 px-3.5 py-3 rounded-[10px] border border-accent/35 bg-surface"
                  key={p.id}
                  data-proposal-id={p.id}
                >
                  <div className="min-w-0 flex flex-col gap-[5px]">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1 px-1.5 py-px rounded-md bg-accent-soft text-accent font-medium">
                        {opLabel(p.op, p.kind)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Folder className="w-3 h-3" />
                        {folderLabel(p.folder)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {author(p.actor)}
                        {p.model ? " · " + p.model : ""}
                      </span>
                      <span>{when(p.created)}</span>
                    </div>
                    <strong className="text-[13.5px] font-semibold text-fg break-words">
                      {p.cardName || p.name}
                    </strong>
                    {p.reason && (
                      <div className="text-[12px] text-fg bg-surface-2 px-2 py-[5px] rounded-md">
                        <b>{m.agentProposalReason}:</b> {p.reason}
                      </div>
                    )}
                    {p.body && <p className="m-0 text-[12.5px] text-muted whitespace-pre-wrap line-clamp-3">{p.body}</p>}
                    {p.tags && p.tags.length > 0 && (
                      <div className="flex flex-wrap gap-[5px] text-[11px] text-fg-soft">
                        {p.tags.map((tag) => (
                          <span key={tag} className="px-1.5 py-px rounded-md bg-chip">#{tag}</span>
                        ))}
                      </div>
                    )}
                    {p.steps && p.steps.length > 0 && (
                      <ul className="m-0 pl-4 text-[12px] text-muted flex flex-col gap-0.5">
                        {p.steps.slice(0, 4).map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                        {p.steps.length > 4 && (
                          <li className="list-none -ml-4 opacity-75">
                            +{p.steps.length - 4}
                          </li>
                        )}
                      </ul>
                    )}
                    {p.files && p.files.length > 0 && (
                      <div className="inline-flex items-center gap-[5px] text-[12px] text-muted">
                        <Paperclip className="w-3 h-3 shrink-0" />
                        <span>{p.files.map((f) => f.name).join(", ")}</span>
                      </div>
                    )}
                    <input
                      className="mt-1 w-full max-w-[420px] px-2 py-[5px] text-[12px] rounded-md border border-edge bg-input text-fg"
                      type="text"
                      maxLength={500}
                      placeholder={m.agentDecisionNotePlaceholder}
                      value={notes[p.id] ?? ""}
                      disabled={!!acting}
                      onChange={(e) =>
                        setNotes((prev) => ({
                          ...prev,
                          [p.id]: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      className="primary"
                      disabled={!!acting}
                      onClick={() => void decide(p.id, true)}
                    >
                      <Check />
                      {busy ? "…" : m.agentProposalApprove}
                    </button>
                    <button
                      disabled={!!acting}
                      onClick={() => void decide(p.id, false)}
                    >
                      <X />
                      {m.agentProposalReject}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {decisions.length > 0 && (
        <details className="mb-[18px]" open={list.length === 0}>
          <summary className="flex items-center gap-[7px] text-fg cursor-pointer list-none mb-2">
            <ClipboardList className="w-[15px] h-[15px] text-accent" />
            <h3 className="m-0 text-[13px] font-semibold">{m.agentDecisionsHeading}</h3>
            <span className="px-[7px] py-px rounded-full bg-accent-soft text-accent text-[11px] font-semibold">{decisions.length}</span>
          </summary>
          <div className="flex flex-col gap-1.5">
            {decisions.map((d) => (
              <div
                className="flex items-start gap-[9px] px-[11px] py-2 rounded-[9px] border border-edge bg-surface"
                key={d.id}
                data-decision-id={d.id}
              >
                {d.status === "approved" ? (
                  <CheckCircle2 className="w-[15px] h-[15px] mt-0.5 shrink-0 text-[#4ade80]" />
                ) : (
                  <XCircle className="w-[15px] h-[15px] mt-0.5 shrink-0 text-muted" />
                )}
                <div className="min-w-0 flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                    <span
                      className={
                        "px-1.5 py-px rounded-md font-medium " +
                        (d.status === "approved"
                          ? "bg-[#22c55e24] text-[#4ade80]"
                          : "bg-chip text-muted")
                      }
                    >
                      {d.status === "approved"
                        ? m.agentDecisionApproved
                        : m.agentDecisionRejected}
                    </span>
                    <span>{folderLabel(d.folder)}</span>
                    <span>
                      {author(d.actor)}
                      {d.model ? " · " + d.model : ""}
                    </span>
                    <span>{when(d.decidedAt)}</span>
                  </div>
                  <strong className="text-[13px] font-semibold text-fg">{d.name}</strong>
                  {d.reason && (
                    <small className="text-[12px] text-muted">
                      {m.agentProposalReason}: {d.reason}
                    </small>
                  )}
                  {d.decisionNote && (
                    <small className="text-[12px] text-muted italic">“{d.decisionNote}”</small>
                  )}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
