import { History, Undo2 } from "lucide-react";
import type { Card, Language, Snapshot } from "../../../../packages/contracts";
import { activityRows } from "../../components/operation-dialog";
import { AgentProposals } from "./agent-proposals";

export function ActivityView({
  events,
  items,
  folderIndex,
  hasUndo,
  live,
  lang,
  ru,
  t,
  author,
  when,
  validView,
  onOpenDestination,
  onReviewEvent,
  onRecoverCopy,
  onUndo,
}: {
  events: Snapshot["events"];
  items: Card[];
  folderIndex: Map<string, Snapshot["folders"][number]>;
  hasUndo: boolean;
  live: boolean;
  lang: Language;
  ru: boolean;
  t: Record<number, string>;
  author: (name: string) => string;
  when: (time?: number) => string;
  validView: (key: string) => boolean;
  onOpenDestination: (destination: string, cardId?: Card["id"]) => void;
  onReviewEvent: (seq: number) => void;
  onRecoverCopy: (seq: number) => void;
  onUndo: () => void;
}) {
  return (
    <>
      <AgentProposals
        folderIndex={folderIndex}
        live={live}
        lang={lang}
        author={author}
        when={when}
      />
      {activityRows(events).map((y, i) => {
        const card = y.folderEvent
          ? undefined
          : items.find((z) => z.id === y.id);
        const destination = y.folderEvent ? String(y.id) : card?.folder;
        return (
          <div className="event" key={y.seq ?? i}>
            <History />
            <button
              disabled={
                !destination ||
                (y.folderEvent && !folderIndex.has(destination))
              }
              onClick={() => {
                if (!destination) return;
                onOpenDestination(
                  validView(destination) ? destination : "inbox",
                  card?.id,
                );
              }}
            >
              <strong>{y.name}</strong>
              <small>
                {author(y.author)}
                {y.model ? " · " + y.model : ""} ·{" "}
                {y.restored && y.action === 50
                  ? ru
                    ? "Восстановлено"
                    : "Restored"
                  : y.batchMove || y.batchFileMove
                    ? ru
                      ? "Перемещено"
                      : "Moved"
                    : t[y.action]}{" "}
                · {when(y.time)}
              </small>
            </button>
            {live && !y.folderEvent && y.seq && (
              <button onClick={() => onReviewEvent(y.seq!)}>
                {y.operationId
                  ? ru
                    ? "Операция"
                    : "Operation"
                  : ru
                    ? "Версии"
                    : "Versions"}
              </button>
            )}
            {!y.folderEvent && y.recoverable && !y.operationId && y.seq && (
              <button
                title={
                  lang === "en"
                    ? "Open previous version as a new card"
                    : "Открыть предыдущую версию как новую карточку"
                }
                onClick={() => onRecoverCopy(y.seq!)}
              >
                <History />
                {lang === "en" ? "Recover copy" : "Вернуть копию"}
              </button>
            )}
            {i === 0 &&
              !y.folderEvent &&
              !y.batchMove &&
              !y.batchFileMove &&
              hasUndo && (
              <button onClick={onUndo}>
                <Undo2 />
                {t[28]}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
