import { call, connect } from "../../packages/client";
import { compactResult, type Page } from "./results";
import { exportFile, importSource } from "./files";
import { uploadFile } from "../../packages/client/upload";
import {
  batchSchema,
  destination,
  fileSession,
  importBatch,
  targetFolder,
} from "./batch";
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
    "storage_import_batch",
    {
      description:
        "Use ONE call for up to 100 files inside the workspace. directory imports photos only (no subfolders), latest selects newest by modification time. Or pass files as paths, adding {path,name?,body?} only for requested captions. destination like Studio/Winter creates Files folders. Original names by default. Exact repeats skipped. Report counts and failures only (zero-based indexes).",
      inputSchema: batchSchema,
    },
    async (args) => {
      const result = await importBatch(script, args);
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
        isError: result.failed.length === result.total,
      };
    },
  );
  server.registerTool(
    "storage_file_folders",
    {
      description:
        "List direct children in Files (default root). Use path like Studio/Winter and create=true to create missing folders. Returns folder id for storage_find_files container. Imports accept destination directly.",
      inputSchema: z
        .object({
          path: destination,
          create: z.boolean().optional(),
          offset,
          limit,
        })
        .strict(),
    },
    async ({ path, create, ...page }) => {
      const { id, created, children } = await call(
        await fileSession(script),
        "fileFolders",
        { path, create },
        "MCP",
      );
      const result = {
        id,
        created,
        children: compactResult("fileFolders", children, page, 3900),
      };
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  );
  server.registerTool(
    "storage_import",
    {
      description:
        "Copy ONE workspace file. For multiple files use storage_import_batch. Defaults to filename. destination is a Files path. folder is a sidebar project ID (requires body).",
      inputSchema: additions
        .pick({
          name: true,
          body: true,
          folder: true,
          model: true,
          requestId: true,
          operationId: true,
        })
        .extend({
          path: z.string().min(1).max(32767),
          name: additions.shape.name.optional(),
          destination,
        })
        .strict(),
    },
    async ({ path, destination, ...card }) => {
      if (card.folder !== "inbox" && !card.body.trim())
        throw Error(
          "Provide body outside Inbox. / Вне входящих нужно описание.",
        );
      const source = await importSource(path);
      const session = await (destination
        ? fileSession(script)
        : connect(script));
      const container = await targetFolder(session, destination);
      const file = await uploadFile(session, source);
      const { id } = await call(
        session,
        "import",
        {
          ...card,
          name: card.name ?? file.name,
          files: [{ ...file, container }],
        },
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
        "Find attachments by filename or title, extension, container (Files folder ID) or folder (project ID). Use id, name and hash for storage_export. Continue with last nextOffset.",
      inputSchema: z.object({
        query: z.string().max(250).optional(),
        extension: z.string().min(1).max(60).optional(),
        folder: z.union([z.uuid(), z.literal("inbox")]).optional(),
        container: z.uuid().optional(),
        offset,
        limit,
      }),
    },
    async ({ limit = 5, offset = 0, ...filters }) => {
      const rows = await call(
        await (filters.container ? fileSession(script) : connect(script)),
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
      "List sidebar projects. For Files use storage_file_folders. Pass last nextOffset as offset for more.",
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
