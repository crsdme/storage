import { History, Undo2 } from "lucide-react";
import type { Card, Language, Snapshot } from "../../../../packages/contracts";
import { activityRows } from "../../components/operation-dialog";
import { msg, eventActionLabel, type Messages } from "../../locales";
import { AgentProposals } from "./agent-proposals";

export function ActivityView({
  events,
  items,
  folderIndex,
  hasUndo,
  live,
  lang,
  ru,
  m,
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
  m: Messages;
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
          <div
            className="event rounded-[var(--radius)] [&>button:first-of-type]:block [&>button:first-of-type]:p-1 [&>button:first-of-type]:gap-3 [&>button:first-of-type]:text-fg [&>button:first-of-type:hover]:bg-transparent [&_small]:flex [&_small]:items-center [&_small]:gap-[5px] [&_small]:mt-[5px]"
            key={y.seq ?? i}
          >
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
                  ? msg(ru).restored
                  : y.batchMove || y.batchFileMove
                    ? msg(ru).cardsMoved
                    : eventActionLabel(lang, y.action)}{" "}
                · {when(y.time)}
              </small>
            </button>
            {live && !y.folderEvent && y.seq && (
              <button onClick={() => onReviewEvent(y.seq!)}>
                {y.operationId
                  ? msg(ru).cardsOperation
                  : msg(ru).cardsVersions}
              </button>
            )}
            {!y.folderEvent && y.recoverable && !y.operationId && y.seq && (
              <button
                title={m.recoverCopyTooltip}
                onClick={() => onRecoverCopy(y.seq!)}
              >
                <History />
                {m.recoverCopy}
              </button>
            )}
            {i === 0 &&
              !y.folderEvent &&
              !y.batchMove &&
              !y.batchFileMove &&
              hasUndo && (
              <button onClick={onUndo}>
                <Undo2 />
                {m.undo}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
