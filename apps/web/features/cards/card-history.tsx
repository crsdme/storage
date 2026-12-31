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
    <section className="mt-2.5 border-t border-edge pt-2">
      <button
        type="button"
        className="w-full justify-start gap-1.5 py-[5px] px-1.5 text-xs text-muted rounded-md hover:bg-hover hover:text-fg [&_svg]:w-[13px] [&_svg]:h-[13px] [&_svg]:flex-none"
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
        <div className="flex flex-col gap-1 mt-1.5">
          {versions.slice(0, 15).map((ev) => {
            const isExpanded = expandedSeq === ev.seq;
            const prev = cache[ev.seq];
            const diffs = prev ? buildDiff(prev, card, ru) : [];
            return (
              <div key={ev.seq} className="border border-edge rounded-lg bg-subtle overflow-hidden">
                <button
                  type="button"
                  className="w-full justify-between py-1.5 px-2 text-xs text-fg hover:bg-hover"
                  onClick={() => void toggleVersion(ev.seq)}
                >
                  <span>
                    {ev.author === "You" ? (msg(ru).you) : ev.author}
                  </span>
                  <span className="text-muted text-[11px]">
                    {ev.time ? when(ev.time) : ""}
                  </span>
                </button>
                {isExpanded && (
                  <div className="pt-1.5 px-2 pb-2 border-t border-edge flex flex-col gap-1.5 text-[11.5px]">
                    {loadingSeq === ev.seq ? (
                      <small>{msg(ru).cardsLoading}</small>
                    ) : prev ? (
                      <>
                        {diffs.length ? (
                          diffs.map((row) => (
                            <div key={row.label} className="flex flex-col gap-0.5">
                              <strong className="text-[11px] text-muted font-medium">{row.label}</strong>
                              <span className="text-[#f87171] whitespace-pre-wrap break-words">− {row.before}</span>
                              <span className="text-[#4ade80] whitespace-pre-wrap break-words">+ {row.after}</span>
                            </div>
                          ))
                        ) : (
                          <small>
                            {msg(ru).cardsMatchesCurrentVersion}
                          </small>
                        )}
                        <button
                          type="button"
                          className="self-start mt-0.5 py-1 px-2 gap-[5px] text-[11.5px] border border-edge-strong rounded-md hover:bg-hover [&_svg]:w-3 [&_svg]:h-3"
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
