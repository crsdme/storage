import type { Archive, Reminder } from "../../packages/contracts";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { join } from "node:path";
import { objects, migrate } from "./objects";
import { attachmentIndex, setupAttachmentIndex } from "./attachment-index";
import { reviewOperation, undoOperation, versions } from "./operations";
import {
  additions,
  all,
  fields,
  folderConflict,
  id,
  idOfEvent,
  revision,
  searchable,
} from "./library-schema";
import {
  boardLayout,
  fileLayout,
  runPreferenceOp,
  snapshot,
} from "./library-layouts";
import { runQueryOp } from "./library-queries";
import { runBatchCardOp, runFolderMutation } from "./library-batch";
import { runBatchFileMove } from "./library-file-move";
import {
  listFileTrash,
  runBatchFileTrash,
  runRestoreFile,
} from "./library-file-trash";
import { runCardMutation } from "./library-mutations";
import {
  countPendingProposals,
  listAgentDecisions,
  listPendingProposals,
  markProposalApproved,
  rejectAgentProposal,
  takePendingProposal,
} from "./agent-proposals";

export { fields, additions };
export type Library = Awaited<ReturnType<typeof library>>;

export async function library(home: string) {
  const store = await objects(home);
  const db = new PGlite(join(home, "db"), { extensions: { pg_trgm } });
  await db.exec(`
 CREATE EXTENSION IF NOT EXISTS pg_trgm;
 CREATE TABLE IF NOT EXISTS preferences (key text primary key, value text not null);
 CREATE TABLE IF NOT EXISTS folders(id uuid primary key, name text not null,parent uuid references folders(id));
 ALTER TABLE folders ADD COLUMN IF NOT EXISTS notes text;
 ALTER TABLE folders ADD COLUMN IF NOT EXISTS favorite boolean;
 CREATE UNIQUE INDEX IF NOT EXISTS unique_folder ON folders(lower(name),parent) NULLS NOT DISTINCT;
 CREATE TABLE IF NOT EXISTS cards(id uuid primary key,data jsonb not null,txt text not null);
 CREATE INDEX IF NOT EXISTS next_reminder ON cards ((data->>'remind')) WHERE data->>'remind'<>'' AND data->>'done'='false';
 CREATE INDEX IF NOT EXISTS terms ON cards USING gin(to_tsvector('russian',txt));
 CREATE INDEX IF NOT EXISTS grams ON cards USING gin(txt gin_trgm_ops);
 CREATE TABLE IF NOT EXISTS events(seq serial primary key,summary jsonb not null, previous jsonb,request_id uuid unique,payload jsonb);
 CREATE INDEX IF NOT EXISTS event_card_seq ON events ((summary->>'id'),seq);
 CREATE INDEX IF NOT EXISTS event_operation ON events ((summary->>'operationId')) WHERE summary->>'operationId' IS NOT NULL;
 CREATE TABLE IF NOT EXISTS proposals(id uuid primary key,op text not null,actor text not null,model text,folder text not null,card_id uuid,name text not null,payload jsonb not null,request_id uuid unique,created bigint not null,status text not null default 'pending',decided_at bigint,decision_note text);
 ALTER TABLE proposals ADD COLUMN IF NOT EXISTS decision_note text;
 CREATE INDEX IF NOT EXISTS proposals_status ON proposals (status,created DESC);
 `);
  await db.transaction(async (tx) => {
    if (
      !(await tx.query("select 1 from preferences where key='objects-v1'")).rows
        .length
    ) {
      await migrate(tx, store);
      await tx.query("insert into preferences values ('objects-v1','ready')");
    }
    await setupAttachmentIndex(tx);
  });
  const index = attachmentIndex(db, store.path);
  index.wake();

  async function run(op: string, arg: Record<string, any> = {}, actor = "CLI") {
    const result = await db.transaction(async (tx) => {
      const rev = await revision(tx);
      const prefResult = await runPreferenceOp(tx, op, arg, rev);
      if (prefResult !== undefined) return prefResult;

      if (op === "sync") {
        const indexRev = index.revision();
        if (rev === arg.rev) {
          const layout = await boardLayout(tx);
          const files = await fileLayout(tx);
          const pendingProposals = await countPendingProposals(tx);
          return {
            rev,
            indexRev,
            pendingProposals,
            ...(files.version !== (arg.fileVersion ?? 0) && {
              fileLayout: files,
            }),
            ...(layout.version !== (arg.boardVersion ?? 0) && {
              boardLayout: layout,
            }),
          };
        }
        return {
          ...(await snapshot(
            tx,
            rev,
            arg.delta === true ? arg.rev : undefined,
          )),
          indexRev,
        };
      }
      if (op === "proposals") return listPendingProposals(tx);
      if (op === "decisions") return listAgentDecisions(tx, arg.limit);
      if (op === "rejectProposal")
        return rejectAgentProposal(tx, arg.id, Date.now(), arg.note);
      if (op === "approveProposal") {
        const proposal = await takePendingProposal(tx, arg.id);
        const now = Date.now();
        const mutation = await runCardMutation(
          tx,
          store,
          proposal.op,
          proposal.payload,
          proposal.actor,
          rev,
          now,
          { bypassReview: true },
        );
        if (!("early" in mutation)) {
          await tx.query(
            "insert into events(summary,previous,request_id,payload) values($1,$2,$3,$4)",
            [
              JSON.stringify(mutation.summary),
              JSON.stringify(mutation.previous),
              mutation.requestId,
              JSON.stringify(mutation.payload),
            ],
          );
        }
        await markProposalApproved(tx, proposal.id, now, arg.note);
        return snapshot(
          tx,
          await revision(tx),
          arg.delta === true ? arg.rev : undefined,
        );
      }
      if (op === "versions") return versions(tx, idOfEvent(arg.seq));
      if (op === "operation") return reviewOperation(tx, idOfEvent(arg.seq));
      if (op === "undoOperation") {
        await undoOperation(tx, idOfEvent(arg.seq), arg.count, searchable);
        return snapshot(
          tx,
          await revision(tx),
          arg.delta === true ? arg.rev : undefined,
        );
      }

      const queryResult = await runQueryOp(tx, op, arg, actor);
      if (queryResult !== undefined) return queryResult;

      if (op === "moveCards" || op === "removeCards")
        return runBatchCardOp(tx, op, arg, actor, rev);
      if (op === "moveFiles") return runBatchFileMove(tx, arg, actor, rev);
      if (op === "trashFiles") return runBatchFileTrash(tx, arg, actor, rev);
      if (op === "fileTrash") return listFileTrash(tx, arg);
      if (op === "restoreFile")
        return runRestoreFile(tx, store, arg, actor, rev);

      if (
        !["add", "import", "attach", "updateProps"].includes(op) &&
        arg.rev !== rev
      ) {
        // A concurrent capture in another card must not invalidate this draft.
        const unaffected =
          ["put", "remove"].includes(op) &&
          Number.isSafeInteger(arg.rev) &&
          arg.rev >= 0 &&
          arg.rev < rev &&
          !(
            await all(
              tx,
              "select 1 from events where seq>$1 and summary->>'id'=$2 limit 1",
              [arg.rev, id.parse(arg.item.id)],
            )
          ).length;
        if (op === "deleteFolder") throw Error(folderConflict);
        if (!unaffected)
          throw Error("Conflict: reload the current version / Обновите данные");
      }

      const time = Date.now();
      let summary,
        previous = null,
        payload = null,
        requestId = null;

      if (op === "deleteFolder" || op === "folder" || op === "updateFolder") {
        summary = await runFolderMutation(tx, op, arg, actor, time);
      } else {
        const mutation = await runCardMutation(
          tx,
          store,
          op,
          arg,
          actor,
          rev,
          time,
        );
        if ("early" in mutation) return mutation.early;
        summary = mutation.summary;
        previous = mutation.previous;
        payload = mutation.payload;
        requestId = mutation.requestId;
      }
      await tx.query(
        "insert into events(summary,previous,request_id,payload) values($1,$2,$3,$4)",
        [
          JSON.stringify(summary),
          JSON.stringify(previous),
          requestId,
          JSON.stringify(payload),
        ],
      );
      if (
        op === "add" ||
        op === "import" ||
        op === "attach" ||
        op === "updateProps"
      )
        return summary;
      return snapshot(
        tx,
        await revision(tx),
        arg.delta === true ? arg.rev : undefined,
      );
    });
    if (
      [
        "add",
        "import",
        "attach",
        "put",
        "undo",
        "restoreCard",
        "restoreFile",
        "undoOperation",
        "approveProposal",
      ].includes(op)
    )
      index.wake();
    return result;
  }

  const hasRequest = async (requestId: string) =>
    (await db.query("select 1 from events where request_id=$1", [requestId]))
      .rows.length > 0;
  // The receipt includes the chosen instant. Edits to the title or body do not re-arm an alert.
  const pendingSQL = `select data->>'name' as name, data->>'remind' as instant,
     'notified:'||c.id::text||':'||(data->>'remind') as receipt,
     (select value from preferences where key='language') as language
     from cards c where data->>'remind'<>'' and data->>'done'='false'
     and not exists (select 1 from preferences where key='notifications' and value='false')
     and not exists (select 1 from preferences where key='notified:'||c.id::text||':'||(data->>'remind'))`;
  const pendingReminders = (until: number) =>
    all<Reminder>(
      db,
      pendingSQL + " and data->>'remind' <= $1 order by instant",
      [new Date(until).toISOString()],
    );
  const hasReminders = async () =>
    !!(await all(db, pendingSQL + " limit 1")).length;
  const privateAlerts = async () =>
    !!(
      await all(
        db,
        "select 1 from preferences where key='privateAlerts' and value='true'",
      )
    ).length;
  const recordReminders = (rows: Reminder[]) =>
    db.transaction(async (tx) => {
      for (const row of rows)
        await tx.query(
          "insert into preferences(key,value) values ($1,$2) on conflict do nothing",
          [row.receipt, new Date().toISOString()],
        );
    });
  const tables = ["preferences", "folders", "cards", "events", "proposals"] as const;
  const exportData = () =>
    db.transaction(async (tx) => {
      const data: Record<string, unknown> = { version: 1 };
      for (const table of tables)
        data[table] = await all(tx, "select * from " + table);
      return data;
    });
  // Called only for a fresh, private recovery directory.
  const restoreData = async (data: Archive) => {
    await db.transaction(async (tx) => {
      if ((await revision(tx)) !== 0) throw Error("Non-empty destination");
      await tx.query("delete from preferences");
      for (const table of tables) {
        const rows = data[table];
        if (!rows) continue;
        for (let i = 0; i < rows.length; i += 500) {
          await tx.query(
            "insert into " +
              table +
              " select * from jsonb_populate_recordset(null::" +
              table +
              ",$1::jsonb)",
            [JSON.stringify(rows.slice(i, i + 500))],
          );
        }
      }
      const last = await revision(tx);
      if (last)
        await tx.query("select setval('events_seq_seq',$1,true)", [last]);
    });
    index.wake();
  };
  return {
    run,
    store,
    hasRequest,
    exportData,
    restoreData,
    pendingReminders,
    hasReminders,
    privateAlerts,
    recordReminders,
    indexing: index.busy,
    async close() {
      await index.close();
      await db.close();
    },
  };
}
