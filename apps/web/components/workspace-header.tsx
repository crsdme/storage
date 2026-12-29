import {
  ArrowLeft,
  ArrowRight,
  PanelLeft,
  PanelRight,
} from "lucide-react";

export function WorkspaceHeader({
  side,
  t,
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
  t: Record<number, string>;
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
