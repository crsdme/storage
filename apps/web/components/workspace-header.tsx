import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Command,
  PanelLeft,
  PanelRight,
  SlidersHorizontal,
} from "lucide-react";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { shortcutLabel } from "./shortcuts";

export function WorkspaceHeader({
  side,
  t,
  crumb,
  title,
  writing,
  filtersOpen,
  filtersActive,
  filterLabel,
  paletteLabel,
  reminderLabel,
  shortcuts,
  pastCount,
  activity,
  modal,
  hasSelected,
  hasRows,
  nav,
  view,
  validView,
  onShowSidebar,
  onGo,
  onToggleFilters,
  onOpenCommands,
  onOpenAlarms,
  onToggleDetails,
}: {
  side: boolean;
  t: Record<number, string>;
  crumb: string;
  title: string;
  writing: boolean;
  filtersOpen: boolean;
  filtersActive: boolean;
  filterLabel: string;
  paletteLabel: string;
  reminderLabel: string;
  shortcuts: Shortcuts;
  pastCount: number;
  activity: boolean;
  modal: string;
  hasSelected: boolean;
  hasRows: boolean;
  nav: { stack: string[]; pos: number };
  view: string;
  validView: (key: string) => boolean;
  onShowSidebar: () => void;
  onGo: (key: string, pos?: number) => void;
  onToggleFilters: () => void;
  onOpenCommands: () => void;
  onOpenAlarms: () => void;
  onToggleDetails: () => void;
}) {
  const historyButtons = [ArrowLeft, ArrowRight].map((Icon, i) => {
    const direction = i ? 1 : -1;
    let p = nav.pos + direction;
    while (nav.stack[p] && (!validView(nav.stack[p]) || nav.stack[p] === view))
      p += direction;
    return (
      <button
        key={i}
        title={t[72 + i]}
        disabled={!nav.stack[p]}
        onClick={() => onGo(nav.stack[p], p)}
      >
        <Icon />
      </button>
    );
  });

  return (
    <header>
      {!side && (
        <button title={t[61]} onClick={onShowSidebar}>
          <PanelLeft />
        </button>
      )}
      {historyButtons}
      <span className="crumb">{crumb}</span>
      <span className="slash">/</span>
      <b>{title}</b>
      <div className="actions">
        <button
          disabled={writing}
          title={filterLabel}
          aria-expanded={filtersOpen}
          aria-controls="search-filters"
          onClick={onToggleFilters}
        >
          <SlidersHorizontal className={filtersActive ? "blue" : ""} />
        </button>
        <button
          disabled={writing}
          className="commandLink"
          title={paletteLabel + " (" + shortcutLabel(shortcuts.commands) + ")"}
          onClick={onOpenCommands}
        >
          <Command />
          <kbd>{shortcutLabel(shortcuts.commands)}</kbd>
        </button>
        <button
          disabled={writing}
          title={reminderLabel}
          aria-label={reminderLabel}
          onClick={onOpenAlarms}
        >
          <Bell className={pastCount ? "alarm" : ""} />
          {pastCount || null}
        </button>
        {!activity && !modal && (
          <button
            disabled={!hasSelected && !hasRows}
            title={t[74]}
            onClick={onToggleDetails}
          >
            <PanelRight className={hasSelected ? "blue" : ""} />
          </button>
        )}
      </div>
    </header>
  );
}
