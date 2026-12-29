import { msg, t } from "../../locales";
import { ChevronDown, ChevronRight, History, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { Activity, Card } from "../../../../packages/contracts";
import { api, live } from "../../lib/api";

type DiffRow = {
  label: string;
  before: string;
  after: string;
};

function statusText(card: Card, ru: boolean) {
  if (card.type !== 31) return msg(ru).note;
  if (card.done) return msg(ru).done;
  if (card.inProgress) return msg(ru).viewsInProgress;
  return msg(ru).viewsToDo;
}

function buildDiff(prev: Card, current: Card, ru: boolean): DiffRow[] {
  const rows: DiffRow[] = [];
  if (prev.name !== current.name) {
    rows.push({
      label: msg(ru).cardsTitle,
      before: prev.name,
      after: current.name,
    });
  }
  if ((prev.body || "") !== (current.body || "")) {
    rows.push({
      label: msg(ru).description,
      before: (prev.body || "").slice(0, 180) || "—",
      after: (current.body || "").slice(0, 180) || "—",
    });
  }
  if (statusText(prev, ru) !== statusText(current, ru)) {
    rows.push({
      label: msg(ru).viewsStatus,
      before: statusText(prev, ru),
      after: statusText(current, ru),
    });
  }
  if ((prev.due || "") !== (current.due || "")) {
    rows.push({
      label: msg(ru).viewsDue,
      before: prev.due || "—",
      after: current.due || "—",
    });
  }
  const prevTags = (prev.tags ?? []).join(", ");
  const curTags = (current.tags ?? []).join(", ");
  if (prevTags !== curTags) {
    rows.push({
      label: msg(ru).cardsTags,
      before: prevTags || "—",
      after: curTags || "—",
    });
  }
  const prevSteps = (prev.steps ?? []).length;
  const curSteps = (current.steps ?? []).length;
  if (prevSteps !== curSteps) {
    rows.push({
      label: msg(ru).cardsSteps,
      before: String(prevSteps),
      after: String(curSteps),
    });
  }
  if (prev.files.length !== current.files.length) {
    rows.push({
      label: msg(ru).attachments,
      before: String(prev.files.length),
      after: String(current.files.length),
    });
  }
  return rows;
}

export function CardHistory({
  card,
  events,
  ru,
  when,
  onRestore,
  onError,
}: {
  card: Card;
  events: Activity[];
  ru: boolean;
  when: (time: number) => string;
  onRestore: (restored: Card) => void;
  onError: (msg: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const [loadingSeq, setLoadingSeq] = useState<number | null>(null);
  const [cache, setCache] = useState<Record<number, Card>>({});

  if (!live) return null;
  const versions = events.filter(
    (e): e is Activity & { seq: number } =>
      e.id === card.id &&
      !e.folderEvent &&
      Boolean(e.recoverable) &&
      typeof e.seq === "number",
  );
  if (!versions.length) return null;

  async function toggleVersion(seq: number) {
    if (expandedSeq === seq) {
      setExpandedSeq(null);
      return;
    }
    setExpandedSeq(seq);
    if (cache[seq]) return;
    setLoadingSeq(seq);
    try {
      const prev = await api("previous", { seq });
      setCache((c) => ({ ...c, [seq]: prev }));
    } catch {
      onError(
        msg(ru).cardsCouldNotLoadThe,
      );
      setExpandedSeq(null);
    } finally {
      setLoadingSeq(null);
    }
  }

  return (
    <section className="cardHistory">
      <button
        type="button"
        className="cardHistoryToggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown /> : <ChevronRight />}
        <History />
        <span>
          {t(ru, "versionHistoryCount", { count: versions.length })}
        </span>
      </button>
      {open && (
        <div className="cardHistoryList">
          {versions.slice(0, 15).map((ev) => {
            const isExpanded = expandedSeq === ev.seq;
            const prev = cache[ev.seq];
            const diffs = prev ? buildDiff(prev, card, ru) : [];
            return (
              <div key={ev.seq} className="cardHistoryItem">
                <button
                  type="button"
                  className="cardHistoryRow"
                  onClick={() => void toggleVersion(ev.seq)}
                >
                  <span className="cardHistoryWho">
                    {ev.author === "You" ? (msg(ru).you) : ev.author}
                  </span>
                  <span className="cardHistoryTime">
                    {ev.time ? when(ev.time) : ""}
                  </span>
                </button>
                {isExpanded && (
                  <div className="cardHistoryDiff">
                    {loadingSeq === ev.seq ? (
                      <small>{msg(ru).cardsLoading}</small>
                    ) : prev ? (
                      <>
                        {diffs.length ? (
                          diffs.map((row) => (
                            <div key={row.label} className="cardHistoryDiffRow">
                              <strong>{row.label}</strong>
                              <span className="diffBefore">− {row.before}</span>
                              <span className="diffAfter">+ {row.after}</span>
                            </div>
                          ))
                        ) : (
                          <small>
                            {msg(ru).cardsMatchesCurrentVersion}
                          </small>
                        )}
                        <button
                          type="button"
                          className="cardHistoryRestore"
                          onClick={() =>
                            onRestore({
                              ...prev,
                              id: card.id,
                              time: Date.now(),
                            })
                          }
                        >
                          <RotateCcw />
                          {msg(ru).cardsRestoreThisVersion}
                        </button>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
