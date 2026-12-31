import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { call, connect } from "../../packages/client";
import { updatePropsInputSchema } from "../../packages/contracts/zod-schemas";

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
      inputSchema: updatePropsInputSchema,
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
