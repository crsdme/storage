import { call, connect } from "../../packages/client";
import { compactResult, type Page } from "./results";
import { exportFile, importSource } from "./files";
import { uploadFile } from "../../packages/client/upload";
export async function mcp(script: string) {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  const { StdioServerTransport } =
    await import("@modelcontextprotocol/sdk/server/stdio.js");
  const { z } = await import("zod");
  const { additions } = await import("../server/library");
  const offset = z.number().int().nonnegative().optional();
  const limit = z.number().int().min(1).max(50).optional();
  const server = new McpServer({
    name: "storage",
    version: process.env.STORAGE_BUILD_VERSION!,
  });
  server.registerTool(
    "storage_import",
    {
      description:
        "Copy one local file (including photos) into Storage as a searchable file card. Path is relative to STORAGE_WORKSPACE or the MCP working directory, or absolute inside it. Set name to a descriptive title and body to searchable context (required outside Inbox). For multiple photos call once per file, sharing operationId and reusing each distinct requestId on retry. Originals stay in place.",
      inputSchema: additions
        .pick({
          name: true,
          body: true,
          folder: true,
          model: true,
          requestId: true,
          operationId: true,
        })
        .extend({ path: z.string().min(1).max(32767) })
        .strict(),
    },
    async ({ path, ...card }) => {
      if (card.folder !== "inbox" && !card.body.trim())
        throw Error(
          "Provide body outside Inbox. / Вне входящих нужно описание.",
        );
      const source = await importSource(path);
      const session = await connect(script);
      const file = await uploadFile(session, source);
      const { id } = await call(
        session,
        "import",
        { ...card, files: [file] },
        "MCP",
      );
      return {
        content: [
          { type: "text", text: JSON.stringify({ id, files: [file.name] }) },
        ],
      };
    },
  );
  server.registerTool(
    "storage_find_files",
    {
      description:
        "Find current attachments by filename or card title, extension and exact folder ID. Use the returned id, name and hash for storage_export. Continue with the last row's nextOffset.",
      inputSchema: z.object({
        query: z.string().max(250).optional(),
        extension: z.string().min(1).max(60).optional(),
        folder: z.union([z.uuid(), z.literal("inbox")]).optional(),
        offset,
        limit,
      }),
    },
    async ({ limit = 5, offset = 0, ...filters }) => {
      const rows = await call(
        await connect(script),
        "findFiles",
        { ...filters, offset, limit: limit + 1 },
        "MCP",
      );
      const page = compactResult("findFiles", rows, { limit }) as {
        nextOffset?: number;
      }[];
      const last = page.at(-1);
      if (last?.nextOffset) last.nextOffset += offset;
      return { content: [{ type: "text", text: JSON.stringify(page) }] };
    },
  );
  server.registerTool(
    "storage_export",
    {
      description:
        "Copy one attachment from storage_find_files to a new folder under STORAGE_WORKSPACE or the MCP process working directory. Returns a local path. Never executes the file.",
      inputSchema: z
        .object({
          id: z.uuid(),
          name: z.string().min(1).max(512),
          hash: z.string().regex(/^[a-f0-9]{64}$/),
        })
        .strict(),
    },
    async (file) => {
      const result = await exportFile(await connect(script), file);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  );
  for (const [op, description, inputSchema] of [
    [
      "add",
      "Create a note or task in inbox by default. Task: kind=task, due YYYY-MM-DD, steps as strings. Remind needs ISO 8601 with offset. Set model if known. Use one operationId UUID per group and a distinct requestId UUID per card, reused on retry.",
      additions,
    ],
    [
      "folders",
      "Folder IDs and names. Five by default. Pass last row's nextOffset as offset for more.",
      z.object({ offset, limit }),
    ],
    [
      "read",
      "Read a card. Long results show counts. Request field steps or files (names only). Continue the same field with offset=nextOffset.",
      z.object({
        id: z.uuid(),
        field: z.enum(["body", "steps", "files"]).optional(),
        offset,
      }),
    ],
    [
      "search",
      "Find cards, or recent cards with empty query. Five by default, top 50 accessible. Continue with last row's nextOffset as offset.",
      z.object({
        query: z.string().max(250),
        limit,
        offset: z.number().int().min(0).max(49).optional(),
      }),
    ],
  ] as const)
    server.registerTool(
      "storage_" + op,
      { description, inputSchema },
      async (arg: unknown) => {
        const page = arg as Page;
        const request =
          op === "search"
            ? {
                ...page,
                limit: Math.min(50, (page.offset ?? 0) + (page.limit ?? 5) + 1),
              }
            : arg;
        const result = await call(await connect(script), op, request, "MCP");
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(compactResult(op, result, page)),
            },
          ],
        };
      },
    );
  await server.connect(new StdioServerTransport());
}
