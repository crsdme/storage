import { home } from "../../packages/client";

export function mcpConfig(script: string) {
  return JSON.stringify(
    {
      mcpServers: {
        storage: {
          command: process.execPath,
          args: [script, "mcp"],
          env: {
            STORAGE_HOME: home,
            ...(process.versions.electron && { ELECTRON_RUN_AS_NODE: "1" }),
          },
        },
      },
    },
    null,
    2,
  );
}
