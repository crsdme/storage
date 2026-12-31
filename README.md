# Storage

**Local-first desktop workspace for tasks, notes, files, and AI agents.**  
100% offline on Windows · Electron + React + TypeScript + embedded PostgreSQL (PGlite) + native MCP & CLI.

![Storage Workspace](docs/screenshots/workspace.png)

---

## Philosophy

- **Your data stays on your disk.** One local PGlite database plus content-addressed attachments (`SHA-256`). No cloud account, no telemetry, no lock-in.
- **Fast and keyboard-first.** Instant startup, single-key card actions (`C`, `E`, `M`, `X`, `S`, `L`, `D`), command palette (`Ctrl+K`), and a global **Snap** capture window with instant screenshots.
- **Flexible without bloat.** Define your own entity types and custom properties, switch any list between `List`, `Kanban`, `Table`, `Gallery`, and `Calendar`, and customize every section of the sidebar.
- **Safe AI collaboration.** Built-in **MCP server** and **CLI** let coding/AI agents read your schema, search cards, and propose updates — with per-folder access controls (`none`, `read`, `review`, `write`) and a human-in-the-loop **Proposals** queue.

---

## Key Features

- **Schema Core (Entity Types & Properties):** Fully customizable card types (`Task`, `Note`, `File`, or your own) with `text`, `number`, `checkbox`, `select`, `multi_select`, `date`, `url`, `relation`, `list`, `files`, `color`, and `reminder` fields.
- **Multi-View Lists:** Multiple views per list — **List**, **Kanban** (group by any select/checkbox/color field with drag-and-drop), **Table** (inline cell editing, sorting, `Count`/`Sum` footers), **Gallery**, and **Calendar**.
- **Custom Sidebar:** Drag-and-drop views, lists, custom sections, dividers, pinned cards, external URLs, and local folders; custom Lucide/emoji icons and colors persisted in the library.
- **WYSIWYG Editor & Smart Quick Add:** TipTap Markdown editor with `Ctrl+V` image paste, plus quick entry parsing for `#tags` and dates (`tomorrow`, `+3d`, `2026-05-10`).
- **Focus Timer & Reminders:** Pomodoro/focus sessions with daily goals, activity heatmap, Windows notifications, and tray background mode.
- **Version History & Verified Backups:** Visual diff + one-click rollback (`Ctrl+Z` undo), integrity verification, and scheduled external backups with automatic test-restore.
- **Themes & Custom Styles:** Built-in presets (`Black`, `Mono`, `Midnight`, `Forest`, `Espresso`) plus custom color editor with saved reusable styles.

<details>
<summary>More screenshots: Kanban Board & Table View</summary>

![Kanban Board](docs/screenshots/board.png)

![Table View](docs/screenshots/table.png)

</details>

---

## Quick Start

### Run from source (Windows x64)

Requirements: **Node.js 22+** (tested on Node.js 26.2.0 / npm 11).

```powershell
git clone <repo-url>
cd storage.app
npm ci
npm run build
npm start
```

### Build desktop app / installer

```powershell
# Portable EXE + verifies build + updates Storage.lnk
npm run desktop

# Build NSIS installer & publish to local auto-updater (%LOCALAPPDATA%\Storage\Updates)
npm run update:local
```

### CLI & MCP

Once running (or installed via the Windows installer), use the CLI from any terminal:

```powershell
storage status
storage add "Ship v0.10" --task --due 2026-12-31
storage search "theme"
storage schema
storage digest
```

MCP configuration can be copied directly from **Settings → Storage → MCP**.

---

## Documentation

- [User & Operations Guide](docs/GUIDE.md) — installer, rollback, local updates, CLI/MCP flags, file folders, diagnostics.
- [Code Map](docs/MAP.md) — repository layout and module boundaries.
- [Architecture](docs/ARCHITECTURE.md) — PGlite schema, RPC, sync, and security model.
- [UI Kit](docs/UI-KIT.md) — Radix UI + Tailwind v4 primitives and tokens.
- [Roadmap](docs/ROADMAP.md) · [Completed Milestones](docs/ROADMAP-DONE.md)
