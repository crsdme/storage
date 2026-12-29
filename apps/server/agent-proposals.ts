import type { Transaction } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  AgentDecision,
  AgentProposal,
  Attachment,
} from "../../packages/contracts";
import { all, id } from "./library-schema";

const noteSchema = z.string().trim().max(500).optional();

type ProposalRow = {
  id: string;
  op: "add" | "import" | "attach" | "updateProps";
  actor: string;
  model: string | null;
  folder: string;
  card_id: string | null;
  name: string;
  payload: Record<string, any>;
  request_id: string | null;
  created: string | number;
  status: string;
  decided_at?: string | number | null;
  decision_note?: string | null;
};

export async function countPendingProposals(tx: Transaction): Promise<number> {
  const [row] = await all<{ n: number }>(
    tx,
    "select count(*)::int as n from proposals where status='pending'",
  );
  return row?.n ?? 0;
}

export async function stageAgentProposal(
  tx: Transaction,
  input: {
    op: "add" | "import" | "attach" | "updateProps";
    actor: string;
    model?: string;
    folder: string;
    cardId?: string | null;
    name: string;
    payload: Record<string, unknown>;
    requestId: string | null;
    time: number;
  },
) {
  if (input.requestId) {
    const [prior] = await all<{ id: string; same: boolean }>(
      tx,
      "select id, (payload=$2::jsonb) as same from proposals where request_id=$1",
      [input.requestId, JSON.stringify(input.payload)],
    );
    if (prior) {
      if (!prior.same) throw Error("Request ID reused");
      return {
        id: prior.id,
        proposalId: prior.id,
        status: "pending",
        pendingReview: true,
      };
    }
  }
  const proposalId = randomUUID();
  await tx.query(
    `insert into proposals(id, op, actor, model, folder, card_id, name, payload, request_id, created, status)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending')`,
    [
      proposalId,
      input.op,
      input.actor,
      input.model ?? null,
      input.folder,
      input.cardId ?? null,
      input.name,
      JSON.stringify(input.payload),
      input.requestId,
      input.time,
    ],
  );
  return {
    id: proposalId,
    proposalId,
    status: "pending",
    pendingReview: true,
  };
}

export async function listPendingProposals(
  tx: Transaction,
): Promise<AgentProposal[]> {
  const rows = await all<ProposalRow>(
    tx,
    "select id,op,actor,model,folder,card_id,name,payload,created from proposals where status='pending' order by created desc",
  );
  if (!rows.length) return [];
  const cardIds = [
    ...new Set(rows.map((r) => r.card_id).filter((v): v is string => !!v)),
  ];
  const cardNames = new Map<string, string>();
  if (cardIds.length) {
    const cards = await all<{ id: string; name: string }>(
      tx,
      "select id, data->>'name' as name from cards where id=any($1::uuid[])",
      [cardIds],
    );
    for (const c of cards) cardNames.set(c.id, c.name);
  }
  return rows.map((row) => {
    const p = row.payload ?? {};
    return {
      id: row.id,
      op: row.op,
      actor: row.actor,
      ...(row.model ? { model: row.model } : {}),
      folder: row.folder,
      ...(row.card_id ? { cardId: row.card_id } : {}),
      ...(row.card_id && cardNames.has(row.card_id)
        ? { cardName: cardNames.get(row.card_id) }
        : {}),
      name: row.name,
      ...(p.kind === "task" || p.kind === "note" ? { kind: p.kind } : {}),
      ...(typeof p.entityType === "string" && p.entityType
        ? { entityType: p.entityType }
        : {}),
      ...(p.props && typeof p.props === "object" ? { props: p.props } : {}),
      ...(typeof p.body === "string" && p.body ? { body: p.body } : {}),
      ...(Array.isArray(p.tags) && p.tags.length ? { tags: p.tags } : {}),
      ...(Array.isArray(p.steps) && p.steps.length ? { steps: p.steps } : {}),
      ...(typeof p.due === "string" && p.due ? { due: p.due } : {}),
      ...(Array.isArray(p.files) && p.files.length
        ? { files: p.files as Attachment[] }
        : {}),
      ...(typeof p.reason === "string" && p.reason ? { reason: p.reason } : {}),
      created: Number(row.created),
    };
  });
}

export async function listAgentDecisions(
  tx: Transaction,
  rawLimit?: unknown,
): Promise<AgentDecision[]> {
  const limit = z.number().int().min(1).max(100).default(30).parse(rawLimit);
  const rows = await all<ProposalRow>(
    tx,
    `select id,op,actor,model,folder,card_id,name,payload,created,status,decided_at,decision_note
     from proposals where status in ('approved','rejected')
     order by decided_at desc nulls last, created desc limit $1`,
    [limit],
  );
  return rows.map((row) => {
    const p = row.payload ?? {};
    return {
      id: row.id,
      op: row.op,
      actor: row.actor,
      ...(row.model ? { model: row.model } : {}),
      folder: row.folder,
      ...(row.card_id ? { cardId: row.card_id } : {}),
      name: row.name,
      ...(typeof p.reason === "string" && p.reason ? { reason: p.reason } : {}),
      status: row.status === "approved" ? "approved" : "rejected",
      ...(row.decision_note ? { decisionNote: row.decision_note } : {}),
      created: Number(row.created),
      decidedAt: Number(row.decided_at ?? row.created),
    };
  });
}

export async function takePendingProposal(tx: Transaction, rawId: unknown) {
  const proposalId = id.parse(rawId);
  const [row] = await all<ProposalRow>(
    tx,
    "select * from proposals where id=$1 and status='pending'",
    [proposalId],
  );
  if (!row)
    throw Error(
      "Proposal not found or already resolved. / Предложение не найдено или уже обработано.",
    );
  return row;
}

export async function markProposalApproved(
  tx: Transaction,
  proposalId: string,
  time: number,
  rawNote?: unknown,
) {
  const note = noteSchema.parse(rawNote) || null;
  await tx.query(
    "update proposals set status='approved', decided_at=$1, decision_note=$2 where id=$3",
    [time, note, proposalId],
  );
}

export async function rejectAgentProposal(
  tx: Transaction,
  rawId: unknown,
  time: number,
  rawNote?: unknown,
): Promise<{ pendingProposals: number }> {
  const proposalId = id.parse(rawId);
  const note = noteSchema.parse(rawNote) || null;
  const [updated] = await all<{ id: string }>(
    tx,
    "update proposals set status='rejected', decided_at=$1, decision_note=$2 where id=$3 and status='pending' returning id",
    [time, note, proposalId],
  );
  if (!updated)
    throw Error(
      "Proposal not found or already resolved. / Предложение не найдено или уже обработано.",
    );
  return { pendingProposals: await countPendingProposals(tx) };
}
