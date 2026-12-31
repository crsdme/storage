import type { Transaction } from "@electric-sql/pglite";
import { updatePropsInputSchema } from "../../packages/contracts/zod-schemas";
import { resolveAgentWriteMode } from "./agent-access";
import { all } from "./library-schema";

const updatePropsArg = updatePropsInputSchema;

export async function prepareUpdateProps(
  tx: Transaction,
  arg: Record<string, unknown>,
  actor: string,
  bypassReview?: boolean,
) {
  const payload = updatePropsArg.parse(arg);
  if (!payload.entityType && !payload.props)
    throw Error("Provide entityType or props. / Укажите entityType или props.");

  const requestId = payload.requestId ?? null;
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
      return { early: prior.summary } as const;
    }
  }

  const key = payload.id;
  const existing = (
    await all(tx, "select data from cards where id=$1", [key])
  )[0]?.data;
  if (!existing) throw Error("Card not found. / Карточка не найдена.");

  let stageReview: {
    op: "updateProps";
    folder: string;
    cardId: string;
    name: string;
  } | null = null;

  if (actor !== "You" && !bypassReview) {
    const mode = await resolveAgentWriteMode(tx, existing.folder);
    if (mode === "review") {
      stageReview = {
        op: "updateProps",
        folder: existing.folder,
        cardId: existing.id,
        name: existing.name,
      };
    }
  }

  const mergedProps = payload.props
    ? { ...(existing.props ?? {}), ...payload.props }
    : existing.props;

  const next = {
    ...existing,
    ...(payload.entityType ? { entityType: payload.entityType } : {}),
    ...(mergedProps !== undefined ? { props: mergedProps } : {}),
  };

  return { key, next, payload, requestId, stageReview } as const;
}
