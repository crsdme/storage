# Storage · Code Map

Use this map before reading files. Architecture rules (400-line file limit for `.ts`/`.tsx`/`.css`, folder layout, layer import boundaries) and `oxlint` are enforced automatically inside `npm run check -- typecheck`.

## Workspace Layout

- `packages/contracts/` — shared types, Zod schemas & IPC registry: `index.ts`, `rpc.ts` (typed `ApiOps`), `ipc.ts` (typed Electron `IPC` channel registry), `zod-schemas.ts` (shared Zod validators), `schema.ts` (entity types & custom properties), `views.ts` (per-list views), `sidebar.ts` (custom sidebar), `repeat.ts`, `search.ts`, `shortcuts.ts`, `tags.ts`.
- `packages/client/` — local session/HTTP client: `index.ts` (typed `call<K extends ApiOp>`), `location.ts`, `upload.ts`, `workspace.ts`.
- `apps/server/` — local HTTP/PGlite server:
  - `library.ts` — DB init, `run()` transaction router, reminders, export/restore.
  - `library-schema.ts`, `library-layouts.ts`, `library-queries.ts`, `library-batch.ts`, `library-mutations.ts`, `library-order.ts`, `library-file-move.ts`, `library-file-trash.ts`.
  - `schema.ts`, `list-views.ts`, `sidebar.ts`, `update-props.ts`, `agent-access.ts`, `agent-proposals.ts`, `digest.ts`, `focus.ts`, `auto-backup.ts`, `file-export.ts`.
  - `http.ts`, `sse.ts` (`/events` real-time push bus), `backup.ts`, `objects.ts`, `operations.ts`, `search-cards.ts`, `attachment-index.ts`, `attachment-text.ts`, `inbox.ts`, `reminders.ts`.
- `apps/desktop/` — Electron shell: `main.ts`, `ipc.ts`, `sidebar-ipc.ts`, `preload.ts`, `updates.ts`, `quick-capture.ts`, `snap-window.ts`, `snap-html.ts`, `auto-backup-scheduler.ts`.
- `apps/web/` — React UI (strict layered layout, Tailwind v4 enabled):
  - `app.tsx` — root shell mounting `LibraryProvider`.
  - `lib/` — UI-free utilities: `api.ts` (typed `api<K extends ApiOp>`), `cn.ts` (`clsx` + `tailwind-merge`), `data.ts`, `duplicates.ts`, `entity-types.ts`, `labels.ts`, `list-appearance.ts`, `markdown-export.ts`, `order.ts`, `similarity.ts`, `ui-state.ts`.
  - `locales/` — modular typed dictionaries (`en/{common,sidebar,cards,views,files,focus,settings}.ts`, `ru/*.ts`, `index.ts` with `msg()`, `t()`, `getMessages()`, `getIntlLocale()`). Inline `ru ?` and Cyrillic strings outside `locales/` are blocked by `arch-check.mjs`.
  - `stores/` — Zustand atomic stores (`ui-store.ts`, `toast-store.ts`).
  - `contexts/` — `library-context.tsx` (`LibraryProvider`, `useLibrary`), `use-app-controller.ts`.
  - `hooks/` — `use-library-sync.ts`, `use-derived-view.ts`, `use-folder-actions.ts`, `use-card-mutations.ts`, `use-bulk-actions.ts`, `use-quick-capture.ts`, `use-app-shortcuts.ts`, `use-focus-timer.ts`, `library-drag.ts`.
  - `components/ui/` — shadcn-style Radix UI + Tailwind v4 primitives (`button`, `input`, `dialog`, `sheet`, `popover`, `select`, `combobox`, `color-menu`, `dropdown-menu`, `context-menu`, `checkbox`, `badge`, `tabs`, `tooltip`, `virtual-list`, `right-panel-grip`, see `docs/UI-KIT.md`). Direct `@radix-ui/*` imports outside `components/ui/` are blocked by `arch-check.mjs`.
  - `components/` — shared app components (`inputs.tsx`, `filter-picker.tsx`, `date-field.tsx`, `date-time-field.tsx`, `notion-editor.tsx`, `list-meta-picker.tsx`, `sidebar-nav.tsx`, `folder-tree.tsx`, `smart-lists-nav.tsx`, `commands.tsx`, `app-popup.tsx`, etc.).
  - `features/` — `workspace-body.tsx`, `app-modals.tsx`, `cards/` (`card-properties.tsx`, `card-property-controls.tsx`, `card-mark.tsx`, `card-details.tsx`, `editor-form.tsx`, `agent-proposals.tsx`), `views/` (`list-multi-view.tsx`, `list-views-bar.tsx`, `list-view-edit-dialog.tsx`, `table-view.tsx`, `multi-kanban-view.tsx`, `view-utils.ts`), `sidebar/` (`custom-sidebar.tsx`, `sidebar-top-nav.tsx`, `sidebar-top-row.tsx`, `sidebar-sections.tsx`, `sidebar-section-item.tsx`, `sidebar-blocks.tsx`, `sidebar-modals.tsx`, `sidebar-helpers.ts`), `files/`, `board/`, `calendar/`, `focus/`, `settings/` (`settings-schema.tsx`, `settings-theme.tsx`), `trash/`.
  - `styles/` — modular CSS (`theme.css` 6 presets + customizer tokens, `ui-kit.css` Radix primitives + animations, `base.css`, `cards.css`, `controls.css`, `palette.css`, `forms.css`, `details.css`, `views.css`, `files-trash.css`, `modals-filters.css`, `settings.css`, `schema.css`, `editor.css`, `list-views.css`, `sidebar-custom.css`, `color-menu.css`), imported via `style.css` and `workspace.css`.
- `apps/mcp/` — MCP stdio server: `index.ts`, `schema-tools.ts`, `batch.ts`, `files.ts`, `results.ts`, `config.ts`.
- `apps/cli/` — `index.ts`.
- `scripts/` — `arch-check.mjs`, `check.mjs`, `run-tests.mjs`, `typecheck.mjs`, `build.mjs`, `dev.mjs`, `publish-local-update.mjs`, `portable.mjs`, `start.mjs`, `benchmark.mjs`.
- `tests/` — `helpers/temp-home.mjs` + feature tests (`test-schema.mjs`, `test-schema-mcp.mjs`, `test-list-views.mjs`, `test-sidebar.mjs`, `test-local.mjs`, `test-desktop.mjs`, etc.). **Put new tests in `tests/test-<topic>.mjs`.**
