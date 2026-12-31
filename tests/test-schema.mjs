import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup } = withTempHome("storage-schema-");
const cliPath = join(process.cwd(), "dist", "storage.mjs");

function cli(...args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
}

async function uiCall(session, op, arg, key = session.key) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + key },
    body: JSON.stringify({ op, arg, actor: "You" }),
  });
  const text = await res.text();
  let body = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

try {
  // Boot backend via CLI.
  const seed = JSON.parse(cli("add", "Schema seed"));
  assert.ok(seed.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

  // 1. Default presets are returned in snapshot and getSchema.
  const initial = await uiCall(session, "getSchema", {});
  assert.equal(initial.ok, true);
  assert.deepEqual(
    initial.body.schema.entityTypes.map((t) => t.id),
    ["task", "note", "file"],
  );

  // 2. Agent key must NOT be allowed to saveSchema (UI-only).
  const denied = await uiCall(
    session,
    "saveSchema",
    { schema: initial.body.schema },
    session.agentKey,
  );
  assert.equal(denied.ok, false);

  // 3. Edit preset + add custom entity type with select/number/url properties.
  const nextSchema = {
    version: initial.body.schema.version,
    entityTypes: [
      ...initial.body.schema.entityTypes,
      {
        id: "bug",
        name: "Bug",
        icon: "flame",
        color: "#ff5b5b",
        properties: [
          {
            id: "severity",
            name: "Severity",
            type: "select",
            options: [
              { id: "p0", label: "Critical", color: "red" },
              { id: "p1", label: "High", color: "yellow" },
            ],
            defaultValue: "p1",
          },
          { id: "estimate", name: "Estimate (h)", type: "number" },
          { id: "repoUrl", name: "Issue URL", type: "url" },
        ],
      },
    ],
  };

  const saved = await uiCall(session, "saveSchema", { schema: nextSchema });
  assert.equal(saved.ok, true, JSON.stringify(saved.body));
  assert.equal(saved.body.schema.version, initial.body.schema.version + 1);
  assert.equal(saved.body.schema.entityTypes.length, 4);

  // 4. Snapshot returns the updated schema.
  const snap = await uiCall(session, "sync", {});
  assert.equal(snap.ok, true);
  assert.equal(snap.body.schema.entityTypes.length, 4);
  assert.equal(snap.body.schema.entityTypes[3].id, "bug");

  // 5. Duplicate property ID is rejected.
  const bad = await uiCall(session, "saveSchema", {
    schema: {
      version: saved.body.schema.version,
      entityTypes: [
        {
          id: "dup",
          name: "Dup",
          icon: "list",
          properties: [
            { id: "a", name: "A", type: "text" },
            { id: "a", name: "A2", type: "number" },
          ],
        },
      ],
    },
  });
  assert.equal(bad.ok, false);

  // 6. Card can store custom entityType and props and persist them.
  const cardId = "22222222-2222-4222-8222-222222222222";
  const putRes = await uiCall(session, "put", {
    rev: snap.body.rev,
    item: {
      id: cardId,
      type: 31,
      entityType: "bug",
      props: {
        severity: "p0",
        estimate: 4,
        repoUrl: "https://github.com/crsdme/storage",
      },
      name: "Fix login crash",
      body: "Repro steps",
      folder: "inbox",
      due: "",
      remind: "",
      star: false,
      pin: false,
      done: false,
      steps: [],
      files: [],
    },
  });
  assert.equal(putRes.ok, true, JSON.stringify(putRes.body));

  const after = await uiCall(session, "sync", {});
  const bugCard = after.body.items.find((c) => c.id === cardId);
  assert.ok(bugCard);
  assert.equal(bugCard.entityType, "bug");
  assert.deepEqual(bugCard.props, {
    severity: "p0",
    estimate: 4,
    repoUrl: "https://github.com/crsdme/storage",
  });

  console.log("passed");
} finally {
  cleanup();
}
