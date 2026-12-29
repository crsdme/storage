import type { Card } from "../../packages/contracts";
import { labelColors } from "../../packages/contracts";
import { scheduleTask } from "../../packages/contracts/repeat";
import {
  normalizeTags,
  tagError,
  validTags,
} from "../../packages/contracts/tags";
import type { Transaction } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { attachment, type objects } from "./objects";
type Objects = Awaited<ReturnType<typeof objects>>;
import {
  additions,
  all,
  card,
  deletedCard,
  fields,
  id,
  idOfEvent,
  searchable,
} from "./library-schema";
import { boardLayout, fileLayout } from "./library-layouts";
import { resolveAgentWriteMode } from "./agent-access";
import { stageAgentProposal } from "./agent-proposals";
import { prepareUpdateProps } from "./update-props";

export type CardMutationResult =
  | { early: unknown }
  | {
      summary: Record<string, unknown>;
      previous: Card | null;
      payload: Record<string, unknown> | null;
      requestId: string | null;
    };

export async function runCardMutation(
  tx: Transaction,
  store: Objects,
  op: string,
  arg: Record<string, any>,
  actor: string,
  rev: number,
  time: number,
  options?: { bypassReview?: boolean },
): Promise<CardMutationResult> {
  let payload: Record<string, any> | null = null;
  let requestId: string | null = null;
  let next: any, key: string, action: number | undefined;
  let trashed = false;
  let stageReview: {
    op: "add" | "import" | "attach" | "updateProps";
    folder: string;
    cardId?: string;
    name: string;
  } | null = null;

  if (op === "restoreCard") {
    const [deleted] = await all(
      tx,
      `select e.previous ${deletedCard} and e.seq=$1`,
      [idOfEvent(arg.seq)],
    );
    if (!deleted)
      throw Error("Card no longer in trash / Карточки больше нет в корзине");
    next = deleted.previous;
    key = next.id;
    if (
      next.folder !== "inbox" &&
      !(await all(tx, "select 1 from folders where id=$1", [next.folder]))
        .length
    )
      next.folder = "inbox";
    action = 50;
  } else if (op === "undo") {
    const last = (
      await all(tx, "select * from events where seq=$1", [rev])
    )[0];
    if (
      !last ||
      last.summary.folderEvent ||
      last.summary.batchMove ||
      last.summary.operationId ||
      last.summary.action === 28
    )
      throw Error("Nothing to undo");
    key = last.summary.id;
    next = last.previous;
    trashed = !!last.summary.restored;
    action = 28;
  } else if (op === "add" || op === "import") {
    payload =
      op === "import"
        ? z
            .object({
              ...fields,
              files: z
                .array(attachment.extend({ container: z.uuid().optional() }))
                .min(1),
              reason: z.string().trim().min(1).max(500).optional(),
              requestId: id.optional(),
              operationId: id.toLowerCase().optional(),
            })
            .parse(arg)
        : additions.parse(arg);
    if (actor !== "You" && !options?.bypassReview) {
      const mode = await resolveAgentWriteMode(tx, payload.folder);
      if (mode === "review") {
        stageReview = {
          op: op as "add" | "import",
          folder: payload.folder,
          name: payload.name,
        };
      }
    }
    if (op === "import" && payload.folder !== "inbox" && !payload.body.trim())
      throw Error("Provide --context outside Inbox");
    if ("files" in payload && payload.files?.length) {
      const files = payload.files;
      await validateFileContainers(tx, files);
      if (op === "import" && arg.skipExisting === true && files.length === 1) {
        const [match] = await all(
          tx,
          `select id from cards where data->>'folder'=$1 and data->>'name'=$2
           and data->>'body'=$3 and data->'files'=$4::jsonb and data->>'type'='33' limit 1`,
          [payload.folder, payload.name, payload.body, JSON.stringify(files)],
        );
        if (match) return { early: { id: match.id, skipped: true } };
      }
    }
    requestId = payload.requestId ?? null;
    if (requestId) {
      const prior = (
        await all(
          tx,
          'select summary,(\'{"remind":""}\'::jsonb || payload)=$2::jsonb as same from events where request_id=$1',
          [requestId, JSON.stringify(payload)],
        )
      )[0];
      if (prior) {
        if (!prior.same) throw Error("Request ID reused");
        return { early: prior.summary };
      }
    }
    key = randomUUID();
    next = card.parse({
      ...payload,
      steps: ("steps" in payload ? payload.steps : undefined)?.map(
        (name: string) => ({ name, done: false }),
      ),
      id: key,
      type:
        op === "import"
          ? 33
          : "kind" in payload && payload.kind === "task"
            ? 31
            : 32,
    });
  } else if (op === "attach") {
    payload = z
      .object({
        id,
        files: z
          .array(attachment.extend({ container: z.uuid().optional() }))
          .min(1)
          .max(100),
        model: z.string().trim().min(1).max(96).optional(),
        reason: z.string().trim().min(1).max(500).optional(),
        requestId: id.optional(),
        operationId: id.toLowerCase().optional(),
      })
      .parse(arg);
    requestId = payload.requestId ?? null;
    if (requestId) {
      const prior = (
        await all(
          tx,
          "select summary,(payload=$2::jsonb) as same from events where request_id=$1",
          [requestId, JSON.stringify(payload)],
        )
      )[0];
      if (prior) {
        if (!prior.same) throw Error("Request ID reused");
        return { early: prior.summary };
      }
    }
    key = payload.id;
    const existing = (
      await all(tx, "select data from cards where id=$1", [key])
    )[0]?.data;
    if (!existing) throw Error("Card not found. / Карточка не найдена.");
    if (actor !== "You" && !options?.bypassReview) {
      const mode = await resolveAgentWriteMode(tx, existing.folder);
      if (mode === "review") {
        stageReview = {
          op: "attach",
          folder: existing.folder,
          cardId: existing.id,
          name: existing.name,
        };
      }
    }
    await validateFileContainers(tx, payload.files);
    next = {
      ...existing,
      files: [...existing.files, ...payload.files],
    };
  } else if (op === "updateProps") {
    const prep = await prepareUpdateProps(tx, arg, actor, options?.bypassReview);
    if ("early" in prep) return { early: prep.early };
    ({ key, next, payload, requestId, stageReview } = prep);
  } else if (op === "put" || op === "remove") {
    key = id.parse(arg.item.id);
    next = op === "put" ? card.parse(arg.item) : null;
  } else throw Error("Unknown operation");

  const previous =
    (await all(tx, "select data from cards where id=$1", [key]))[0]?.data ??
    null;

  if (next && op === "put") {
    await normalizePutFields(tx, key, next, previous, arg.item, time);
  }
  if (next) {
    for (const f of next.files) await store.verify(f);
    if (
      next.folder !== "inbox" &&
      !(await all(tx, "select 1 from folders where id=$1", [next.folder]))
        .length
    )
      throw Error("Folder not found");
    if (next.due && next.type !== 31) throw Error("Only tasks have due dates");
    if (stageReview && payload) {
      const staged = await stageAgentProposal(tx, {
        op: stageReview.op,
        actor,
        model: typeof payload.model === "string" ? payload.model : undefined,
        folder: stageReview.folder,
        cardId: stageReview.cardId ?? null,
        name: stageReview.name,
        payload,
        requestId,
        time,
      });
      return { early: staged };
    }
    if (next.done || next.type !== 31 || !next.inProgress)
      delete next.inProgress;
    const column = next.boardColumn;
    if (!next.inProgress) delete next.boardColumn;
    else if (
      column &&
      !(await boardLayout(tx)).columns.some((c) => c.id === column)
    ) {
      if (op === "put" && previous?.boardColumn !== next.boardColumn)
        throw Error("Column no longer exists. / Колонка больше не существует.");
      delete next.boardColumn;
    }
    if (!action)
      next = {
        ...next,
        time,
        author: previous?.author || actor,
        model:
          previous?.model ??
          (op === "add" || op === "import" ? next.model : undefined),
        doneAt: next.done ? previous?.doneAt || time : null,
      };
    await tx.query(
      "insert into cards values ($1,$2,$3) on conflict(id) do update set data=excluded.data,txt=excluded.txt",
      [key, JSON.stringify(next), searchable(next)],
    );
  } else {
    if (!previous) throw Error("Card not found");
    await tx.query("delete from cards where id=$1", [key]);
  }
  const { name, folder } = next || previous;
  const summary = {
    id: key,
    name,
    folder,
    time,
    author: actor,
    model: payload?.model,
    operationId: payload?.operationId,
    restored: op === "restoreCard" || undefined,
    trashed: trashed || undefined,
    action: action ?? (!next ? 51 : previous ? 49 : 50),
  };
  return { summary, previous, payload, requestId };
}

async function validateFileContainers(
  tx: Transaction,
  files: Card["files"],
) {
  if (!files.some((f) => f.container)) return;
  const valid = new Set((await fileLayout(tx)).folders.map((f) => f.id));
  if (files.some((f) => f.container && !valid.has(f.container)))
    throw Error(
      "File folder no longer exists. / Папка файлов больше не существует.",
    );
}

async function normalizePutFields(
  tx: Transaction,
  key: string,
  next: any,
  previous: any,
  rawItem: Record<string, any>,
  time: number,
) {
  if (next.files.some((file: Card["files"][number]) => file.container)) {
    const valid = new Set((await fileLayout(tx)).folders.map((f) => f.id));
    for (const file of next.files) {
      if (!file.container || valid.has(file.container)) continue;
      if (
        !previous?.files.some(
          (old: Card["files"][number]) =>
            old.container === file.container &&
            old.hash === file.hash &&
            old.name === file.name,
        )
      )
        throw Error(
          "File folder no longer exists. / Папка файлов больше не существует.",
        );
      delete file.container;
    }
  }
  next.repeat =
    rawItem.repeat === undefined ? previous?.repeat : rawItem.repeat;
  scheduleTask(next, previous, new Date(time));
  const color = z
    .enum(labelColors)
    .nullish()
    .safeParse(rawItem.color === undefined ? previous?.color : rawItem.color);
  if (!color.success)
    throw Error("Invalid label color / Недопустимый цвет метки");
  if (color.data) next.color = color.data;
  const tags = z
    .array(z.string())
    .transform(normalizeTags)
    .refine(validTags)
    .safeParse(
      rawItem.tags === undefined ? (previous?.tags ?? []) : rawItem.tags,
    );
  if (!tags.success) throw Error(tagError.en + " / " + tagError.ru);
  if (tags.data.length) next.tags = tags.data;
  const links = z
    .array(id.toLowerCase())
    .safeParse(
      rawItem.linkedIds === undefined
        ? (previous?.linkedIds ?? [])
        : rawItem.linkedIds,
    );
  if (
    !links.success ||
    links.data.includes(key.toLowerCase()) ||
    new Set(links.data).size !== links.data.length
  )
    throw Error(
      "Invalid or repeated card link. / Некорректная или повторная ссылка на карточку.",
    );
  const retained = new Set<string>(previous?.linkedIds);
  const added = links.data.filter((target) => !retained.has(target));
  if (
    added.length &&
    (
      await all(tx, "select id from cards where id = any($1::uuid[])", [added])
    ).length !== added.length
  )
    throw Error(
      "Linked card no longer exists. Remove the link. / Карточка удалена. Уберите ссылку на неё.",
    );
  if (links.data.length) next.linkedIds = links.data;
}
