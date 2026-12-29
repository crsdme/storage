import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { call, connect } from "../../packages/client";

const propValue = z.union([
  z.string().max(10000),
  z.number(),
  z.boolean(),
  z.array(z.string().max(512)).max(200),
  z.null(),
]);

export function registerSchemaTools(server: McpServer, script: string) {
  server.registerTool(
    "storage_schema",
    {
      description:
        "Read-only schema of the library: custom entity types, their property definitions (types, select options), and configured list views for accessible folders.",
      inputSchema: z.object({}).strict(),
    },
    async () => {
      const result = await call(await connect(script), "schema", {}, "MCP");
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
      };
    },
  );

  server.registerTool(
    "storage_update_props",
    {
      description:
        "Update custom property cells (props) and/or entityType of an existing card by ID. Respects per-folder agentAccess (staged as a Proposal when folder mode is 'review', rejected on 'read'/'none'). Call storage_schema first to inspect valid entityType IDs, property IDs, and select option IDs.",
      inputSchema: z
        .object({
          id: z.uuid(),
          entityType: z.string().trim().min(1).max(64).optional(),
          props: z.record(z.string().trim().min(1).max(64), propValue).optional(),
          model: z.string().trim().min(1).max(96).optional(),
          reason: z.string().trim().min(1).max(500).optional(),
          requestId: z.uuid().optional(),
          operationId: z.uuid().optional(),
        })
        .strict(),
    },
    async (args) => {
      const result = await call(
        await connect(script),
        "updateProps",
        args,
        "MCP",
      );
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
      };
    },
  );
}
