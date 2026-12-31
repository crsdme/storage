import type { Messages } from "../locales";
import {
  ArrowLeft,
  ArrowRight,
  PanelLeft,
  PanelRight,
} from "lucide-react";

export function WorkspaceHeader({
  side,
  m,
  crumb,
  title,
  activity,
  modal,
  hasSelected,
  hasRows,
  nav,
  view,
  validView,
  onShowSidebar,
  onGo,
  onToggleDetails,
}: {
  side: boolean;
  m: Messages;
  crumb: string;
  title: string;
  activity: boolean;
  modal: string;
  hasSelected: boolean;
  hasRows: boolean;
  nav: { stack: string[]; pos: number };
  view: string;
  validView: (key: string) => boolean;
  onShowSidebar: () => void;
  onGo: (key: string, pos?: number) => void;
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
        title={i ? m.next : m.previous}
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
        <button title={m.toggleSidebar} onClick={onShowSidebar}>
          <PanelLeft />
        </button>
      )}
      {historyButtons}
      <span className="crumb ml-0 font-[550] text-fg-soft">{crumb}</span>
      <span className="text-muted mx-[3px]">/</span>
      <b>{title}</b>
      <div className="actions">
        {!activity && modal !== "settings" && (
          <button
            disabled={!hasSelected && !hasRows && modal !== "edit" && modal !== "alarms"}
            title={m.openDetails}
            onClick={onToggleDetails}
          >
            <PanelRight
              className={
                hasSelected || modal === "edit" || modal === "alarms" ? "blue" : ""
              }
            />
          </button>
        )}
      </div>
    </header>
  );
}
