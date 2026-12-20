import { call, connect } from "../../packages/client";
export async function mcp(script: string) {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  const { StdioServerTransport } =
    await import("@modelcontextprotocol/sdk/server/stdio.js");
  const { z } = await import("zod");
  const { additions } = await import("../server/library");
  const server = new McpServer({
    name: "storage",
    version: process.env.STORAGE_BUILD_VERSION!,
  });
  for (const [op, description, inputSchema] of [
    [
      "add",
      "Create one note or task. Default folder inbox. For a task use kind=task, due YYYY-MM-DD, optional steps (strings). A reminder requires remind in ISO 8601 with an explicit UTC offset. Optionally set model to your actual model name when known. Use the same requestId UUID for retries.",
      additions,
    ],
    ["folders", "List local folders and IDs.", z.object({})],
    [
      "read",
      "Read one card by ID, without file contents.",
      z.object({ id: z.uuid() }),
    ],
    [
      "search",
      "Find cards by text. Empty query lists recent cards.",
      z.object({
        query: z.string().max(250),
        limit: z.number().int().min(1).max(50).optional(),
      }),
    ],
  ] as const)
    server.registerTool(
      "storage_" + op,
      { description, inputSchema },
      async (arg: unknown) => ({
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              await call(await connect(script), op, arg, "MCP"),
            ),
          },
        ],
      }),
    );
  await server.connect(new StdioServerTransport());
}
