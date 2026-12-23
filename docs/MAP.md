# Storage · Code Map

Use this map before reading files. Architecture rules (400-line file limit for `.ts`/`.tsx`/`.css`, folder layout, layer import boundaries) and `oxlint` are enforced automatically inside `npm run check -- typecheck`.

## Workspace Layout

- `packages/contracts/` — shared types & pure helpers: `index.ts`, `rpc.ts` (typed `ApiOps` request/response map), `repeat.ts`, `search.ts`, `shortcuts.ts`, `tags.ts`.
- `packages/client/` — local session/HTTP client: `index.ts` (typed `call<K extends ApiOp>`), `location.ts`, `upload.ts`, `workspace.ts`.
- `apps/server/` — local HTTP/PGlite server:
  - `library.ts` — DB init, `run()` transaction router, reminders, export/restore.
  - `library-schema.ts`, `library-layouts.ts`, `library-queries.ts`, `library-batch.ts`, `library-mutations.ts`.
  - `http.ts`, `backup.ts`, `objects.ts`, `operations.ts`, `search-cards.ts`, `attachment-index.ts`, `attachment-text.ts`, `inbox.ts`, `reminders.ts`.
- `apps/desktop/` — Electron shell: `main.ts`, `ipc.ts`, `preload.ts`, `updates.ts`.
- `apps/web/` — React UI (strict layered layout, Tailwind v4 enabled):
  - `app.tsx` — root shell mounting `LibraryProvider`.
  - `lib/` — UI-free utilities: `api.ts` (typed `api<K extends ApiOp>`), `data.ts`, `duplicates.ts`, `labels.ts`, `markdown-export.ts`, `similarity.ts`.
  - `locales/` — typed dictionaries (`en.ts`, `ru.ts`, `index.ts`).
  - `contexts/` — `library-context.tsx` (`LibraryProvider`, `useLibrary`), `use-app-controller.ts`.
  - `hooks/` — `use-library-sync.ts`, `use-derived-view.ts`, `use-folder-actions.ts`, `use-card-mutations.ts`, `use-bulk-actions.ts`, `use-quick-capture.ts`, `use-app-shortcuts.ts`, `library-drag.ts`.
  - `components/` — shared UI primitives, navigation, popups & dialogs.
  - `features/` — `workspace-body.tsx`, `app-modals.tsx`, `cards/` (incl. `card-details-slot.tsx`), `files/`, `board/`, `calendar/`, `settings/`.
  - `styles/` — modular CSS (`base.css`, `cards.css`, `controls.css`, `palette.css`, `forms.css`, `details.css`, `views.css`, `files-trash.css`), imported via `style.css` (with Tailwind v4) and `workspace.css`.
- `apps/mcp/` — MCP stdio server: `index.ts`, `batch.ts`, `files.ts`, `results.ts`, `config.ts`.
- `apps/cli/` — `index.ts`.
- `scripts/` — `arch-check.mjs`, `check.mjs` (quiet test runner), `build.mjs`, `portable.mjs`, `start.mjs`, `sign-update.mjs`, `benchmark.mjs`, `Setup.cs`, `test-installer.ps1`, `shortcut.ps1`.
- `tests/` — `helpers/temp-home.mjs`, `test.mjs`, `test-local.mjs`, `test-desktop.mjs`, `test-mcp-import.mjs`, `test-objects.mjs`, `test-location.mjs`, `test-updates.mjs`. **Put new tests in `tests/test-<topic>.mjs`.**
