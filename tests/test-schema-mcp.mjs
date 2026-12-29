import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup } = withTempHome("storage-schema-mcp-");
const cliPath = join(process.cwd(), "dist", "storage.mjs");

function cli(...args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
}

async function rpc(session, op, arg, key = session.key, actor = "You") {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + key },
    body: JSON.stringify({ op, arg, actor }),
  });
  const text = await res.text();
  let body = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

try {
  const seed = JSON.parse(cli("add", "Schema MCP seed"));
  assert.ok(seed.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

  // 1. UI creates a custom entity type "Bug" with severity select + points number,
  //    plus a private folder with agentAccess = "none" and a custom view on it.
  const got = await rpc(session, "getSchema", {});
  assert.equal(got.ok, true);
  const nextSchema = {
    ...got.body.schema,
    entityTypes: [
      ...got.body.schema.entityTypes,
      {
        id: "et_bug",
        name: "Bug",
        icon: "flame",
        color: "#f87171",
        properties: [
          {
            id: "severity",
            name: "Severity",
            type: "select",
            options: [
              { id: "high", label: "High", color: "red" },
              { id: "low", label: "Low", color: "green" },
            ],
          },
          { id: "points", name: "Points", type: "number" },
        ],
      },
    ],
  };
  assert.equal((await rpc(session, "saveSchema", { schema: nextSchema })).ok, true);

  const syncRes = await rpc(session, "sync", {});
  const secretFolderId = randomUUID();
  const folderRes = await rpc(session, "folder", {
    row: [secretFolderId, "Secret", null],
    rev: syncRes.body.rev,
  });
  assert.equal(folderRes.ok, true);
  assert.equal(
    (
      await rpc(session, "saveListViews", {
        folder: secretFolderId,
        views: [{ id: "v_secret", name: "Secret table", kind: "table" }],
      })
    ).ok,
    true,
  );
  assert.equal(
    (
      await rpc(session, "agentAccess", {
        folder: secretFolderId,
        access: "none",
      })
    ).ok,
    true,
  );

  // 2. Agent reads schema: sees custom entity type, does NOT see secret folder's views.
  const agentSchema = await rpc(
    session,
    "schema",
    {},
    session.agentKey,
    "MCP",
  );
  assert.equal(agentSchema.ok, true);
  assert.ok(
    agentSchema.body.schema.entityTypes.some((t) => t.id === "et_bug"),
  );
  assert.equal(agentSchema.body.listViews[secretFolderId], undefined);

  // CLI `storage schema` also works.
  const cliSchema = JSON.parse(cli("schema"));
  assert.ok(cliSchema.schema.entityTypes.some((t) => t.id === "et_bug"));

  // 3. Agent creates a Bug card with custom props.
  const added = await rpc(
    session,
    "add",
    {
      name: "Fix login crash",
      kind: "task",
      entityType: "et_bug",
      props: { severity: "high", points: 5 },
      folder: "inbox",
    },
    session.agentKey,
    "MCP",
  );
  assert.equal(added.ok, true);
  const bugId = added.body.id;

  // 4. Agent searches by entityType and custom prop.
  const byType = await rpc(
    session,
    "search",
    { query: "", entityType: "et_bug", limit: 10 },
    session.agentKey,
    "MCP",
  );
  assert.equal(byType.ok, true);
  assert.equal(byType.body.length, 1);
  assert.equal(byType.body[0].id, bugId);
  assert.equal(byType.body[0].entityType, "et_bug");

  const byProp = await rpc(
    session,
    "search",
    { query: "", prop: { id: "severity", value: "high" }, limit: 10 },
    session.agentKey,
    "MCP",
  );
  assert.equal(byProp.ok, true);
  assert.equal(byProp.body.length, 1);
  assert.equal(byProp.body[0].id, bugId);

  const byWrongProp = await rpc(
    session,
    "search",
    { query: "", prop: { id: "severity", value: "low" }, limit: 10 },
    session.agentKey,
    "MCP",
  );
  assert.equal(byWrongProp.ok, true);
  assert.equal(byWrongProp.body.length, 0);

  // 5. Switch inbox to "review" -> updateProps stages a Proposal -> approveProposal applies it.
  assert.equal(
    (await rpc(session, "agentAccess", { folder: "inbox", access: "review" }))
      .ok,
    true,
  );
  const staged = await rpc(
    session,
    "updateProps",
    {
      id: bugId,
      props: { severity: "low", points: 3 },
      reason: "Re-triaged",
    },
    session.agentKey,
    "MCP",
  );
  assert.equal(staged.ok, true);
  assert.equal(staged.body.pendingReview, true);
  assert.ok(staged.body.proposalId);

  const proposals = await rpc(session, "proposals", {});
  assert.equal(proposals.ok, true);
  const propRow = proposals.body.find((p) => p.id === staged.body.proposalId);
  assert.equal(propRow.op, "updateProps");
  assert.equal(propRow.props.severity, "low");

  const approved = await rpc(session, "approveProposal", {
    id: staged.body.proposalId,
  });
  assert.equal(approved.ok, true);

  const afterRead = await rpc(
    session,
    "read",
    { id: bugId },
    session.agentKey,
    "MCP",
  );
  assert.equal(afterRead.ok, true);
  assert.equal(afterRead.body.props.severity, "low");
  assert.equal(afterRead.body.props.points, 3);

  // 6. Switch inbox to "read" -> updateProps is denied.
  assert.equal(
    (await rpc(session, "agentAccess", { folder: "inbox", access: "read" }))
      .ok,
    true,
  );
  const denied = await rpc(
    session,
    "updateProps",
    { id: bugId, props: { points: 99 } },
    session.agentKey,
    "MCP",
  );
  assert.equal(denied.ok, false);

  // 7. Digest includes byEntityType and supports entityType filter.
  const digestAll = await rpc(session, "digest", {}, session.agentKey, "MCP");
  assert.equal(digestAll.ok, true);
  assert.equal(digestAll.body.byEntityType.Bug, 1);
  assert.ok(digestAll.body.markdown.includes("## By entity type"));

  const digestBug = await rpc(
    session,
    "digest",
    { entityType: "et_bug" },
    session.agentKey,
    "MCP",
  );
  assert.equal(digestBug.ok, true);
  assert.equal(digestBug.body.inboxTotal, 1);
  assert.ok(digestBug.body.scope.includes("Type: Bug"));
} finally {
  try {
    cli("stop");
  } catch {}
  cleanup();
}
