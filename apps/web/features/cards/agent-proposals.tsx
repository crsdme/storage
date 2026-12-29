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
    if (op === "updateProps")
      return lang === "ru" ? "Обновление свойств" : "Update properties";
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
          className="proposalsSection"
          aria-label={m.agentProposalsHeading}
        >
          <div className="proposalsHead">
            <Sparkles />
            <h3>{m.agentProposalsHeading}</h3>
            <span className="proposalsCount">{list.length}</span>
          </div>
          <div className="proposalsList">
            {list.map((p) => {
              const busy = acting === p.id;
              return (
                <div
                  className="proposalCard"
                  key={p.id}
                  data-proposal-id={p.id}
                >
                  <div className="proposalMain">
                    <div className="proposalMeta">
                      <span className="proposalKind">
                        {opLabel(p.op, p.kind)}
                      </span>
                      <span>
                        <Folder />
                        {folderLabel(p.folder)}
                      </span>
                      <span>
                        {author(p.actor)}
                        {p.model ? " · " + p.model : ""}
                      </span>
                      <span>{when(p.created)}</span>
                    </div>
                    <strong className="proposalTitle">
                      {p.cardName || p.name}
                    </strong>
                    {p.reason && (
                      <div className="proposalReason">
                        <b>{m.agentProposalReason}:</b> {p.reason}
                      </div>
                    )}
                    {p.body && <p className="proposalBody">{p.body}</p>}
                    {p.tags && p.tags.length > 0 && (
                      <div className="proposalTags">
                        {p.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    )}
                    {p.steps && p.steps.length > 0 && (
                      <ul className="proposalSteps">
                        {p.steps.slice(0, 4).map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                        {p.steps.length > 4 && (
                          <li className="proposalMore">
                            +{p.steps.length - 4}
                          </li>
                        )}
                      </ul>
                    )}
                    {p.files && p.files.length > 0 && (
                      <div className="proposalFiles">
                        <Paperclip />
                        <span>{p.files.map((f) => f.name).join(", ")}</span>
                      </div>
                    )}
                    <input
                      className="proposalNoteInput"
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
                  <div className="proposalActions">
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
        <details className="decisionsSection" open={list.length === 0}>
          <summary className="proposalsHead">
            <ClipboardList />
            <h3>{m.agentDecisionsHeading}</h3>
            <span className="proposalsCount">{decisions.length}</span>
          </summary>
          <div className="decisionsList">
            {decisions.map((d) => (
              <div
                className={"decisionRow " + d.status}
                key={d.id}
                data-decision-id={d.id}
              >
                {d.status === "approved" ? <CheckCircle2 /> : <XCircle />}
                <div className="decisionBody">
                  <div className="proposalMeta">
                    <span className={"decisionBadge " + d.status}>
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
                  <strong>{d.name}</strong>
                  {d.reason && (
                    <small className="decisionText">
                      {m.agentProposalReason}: {d.reason}
                    </small>
                  )}
                  {d.decisionNote && (
                    <small className="decisionNote">“{d.decisionNote}”</small>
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
