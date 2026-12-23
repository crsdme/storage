# Storage · Code Map

Use this map before reading files. Architecture rules (400-line file limit, folder layout, layer import boundaries) are enforced automatically by `scripts/arch-check.mjs` inside `npm run check -- typecheck`.

## Workspace Layout

- `packages/contracts/` — shared types & pure helpers: `index.ts`, `repeat.ts`, `search.ts`, `shortcuts.ts`, `tags.ts`.
- `packages/client/` — local session/HTTP client: `index.ts`, `location.ts`, `upload.ts`, `workspace.ts`.
- `apps/server/` — local HTTP/PGlite server:
  - `library.ts` — DB init, `run()` transaction router, reminders, export/restore (~240 lines).
  - `library-schema.ts` — Zod schemas, SQL constants, `searchable`, `all`, `revision`.
  - `library-layouts.ts` — `fileLayout`, `boardLayout`, `snapshot`, preferences.
  - `library-queries.ts` — read ops (`trash`, `previous`, `folders`, `search`, `findFiles`, `read`/`exportFile`).
  - `library-batch.ts` — `moveCards`, `removeCards`, `deleteFolder`, `folder`/`updateFolder`.
  - `library-mutations.ts` — single-card mutations (`add`, `import`, `put`, `remove`, `undo`, `restoreCard`).
  - `http.ts` — auth split (`ui` vs `agent`), routes, upload/preview/download, `/api` dispatch.
  - `backup.ts` — `check()`, `backup()`, `restore()`, `copyLibrary()`.
  - `objects.ts` — SHA-256 object store & WebP preview cache.
  - `operations.ts`, `search-cards.ts`, `attachment-index.ts`, `attachment-text.ts`, `inbox.ts`, `reminders.ts`.
- `apps/desktop/` — Electron shell: `main.ts` (lifecycle, window, tray), `ipc.ts` (IPC handlers), `preload.ts`, `updates.ts`.
- `apps/web/` — React UI (strict layered layout, no extra `.ts`/`.tsx` in root):
  - `app.tsx` — root wiring of hooks and top-level layout.
  - `lib/` — UI-free utilities: `api.ts`, `data.ts`, `duplicates.ts`, `labels.ts`, `markdown-export.ts`, `similarity.ts`.
  - `hooks/` — state & domain hooks: `use-library-sync.ts`, `use-derived-view.ts`, `use-folder-actions.ts`, `use-card-mutations.ts`, `use-bulk-actions.ts`, `use-app-shortcuts.ts`, `library-drag.ts`.
  - `components/` — shared UI primitives, navigation, popups & dialogs: `workspace-header.tsx`, `sidebar-nav.tsx`, `app-popup.tsx`, `commands.tsx`, `inputs.tsx`, `card-steps.tsx`, `color-label.tsx`, `confirm-dialog.tsx`, `desktop.tsx`, `description.tsx`, `description-field.tsx`, `folder-delete.tsx`, `folder-tree.tsx`, `markdown-body.tsx`, `operation-dialog.tsx`, `reminders-modal.tsx`, `repeat-field.tsx`, `search-filters.tsx`, `shortcuts.tsx`, `trash-dialog.tsx`, `updates.tsx`.
  - `features/` — domain screens:
    - `workspace-body.tsx`, `app-modals.tsx`
    - `cards/`: `card-list.tsx`, `activity-view.tsx`, `quick-add.tsx`, `card-details.tsx`, `card-attachments.tsx`, `card-links.tsx`, `card-selection.tsx`, `card-templates.tsx`, `similar-cards.tsx`, `editor-form.tsx`.
    - `files/`: `file-folders.tsx`, `file-folder-tiles.tsx`, `attachment-gallery.tsx`.
    - `board/`: `task-board.tsx`, `board-columns.tsx`.
    - `calendar/`: `calendar.tsx`.
    - `settings/`: `settings-panel.tsx`, `settings-storage.tsx`.
  - Styles: `style.css` (base/theme), `workspace.css` (panels/layout).
- `apps/mcp/` — MCP stdio server: `index.ts`, `batch.ts`, `files.ts`, `results.ts`, `config.ts`.
- `apps/cli/` — `index.ts`.
- `scripts/` — `arch-check.mjs` (architecture guard), `check.mjs`, `build.mjs`, `portable.mjs`, `start.mjs`, `sign-update.mjs`, `benchmark.mjs`, `Setup.cs`, `test-installer.ps1`, `shortcut.ps1`.
- Tests (root): `test.mjs`, `test-local.mjs`, `test-desktop.mjs`, `test-mcp-import.mjs`, `test-objects.mjs`, `test-location.mjs`, `test-updates.mjs`. **Put new tests in separate `test-<topic>.mjs` files.**
