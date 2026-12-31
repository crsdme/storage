import { msg } from "../locales";
import React, { useState, useRef, useLayoutEffect } from "react";
import { Search, type LucideIcon, CornerDownLeft } from "lucide-react";

export type Action = {
  label: string;
  icon: LucideIcon;
  run: () => void;
  hint?: string;
  group?: string;
  danger?: boolean;
};
export type Point = {
  left: number;
  top: number;
  anchorTop?: number;
  anchorRight?: number;
};
export function Actions({
  actions,
  title,
  point,
  close,
  ru,
  onSearch,
}: {
  actions: Action[];
  title: string;
  point?: Point;
  close: () => void;
  ru: boolean;
  onSearch?: (query: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const terms = query.trim().toLocaleLowerCase().split(/\s+/);
  const [limit, setLimit] = useState(80);
  const matches = actions.filter((a) =>
    terms.every((word) =>
      (a.label + " " + (a.group || "")).toLocaleLowerCase().includes(word),
    ),
  );
  const term = query.trim();
  const results = matches.slice(0, limit);
  if (onSearch && term)
    results.push({
      icon: Search,
      label:
        (msg(ru).viewsSearchLibraryFor) +
        term +
        (msg(ru).viewsLabel),
      run: () => onSearch(term),
    });
  const selected = Math.max(0, Math.min(index, results.length - 1));
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    function position() {
      if (point) {
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const fitsRight = point.left + w + 8 <= innerWidth;
        const rawLeft =
          !fitsRight && point.anchorRight != null
            ? point.anchorRight - w
            : point.left;
        const left = Math.max(8, Math.min(rawLeft, innerWidth - w - 8));

        const fitsBelow = point.top + h + 8 <= innerHeight;
        const rawTop = !fitsBelow
          ? (point.anchorTop ?? point.top) - h - 6
          : point.top;
        const top = Math.max(8, Math.min(rawTop, innerHeight - h - 8));
        el.style.left = left + "px";
        el.style.top = top + "px";
      }
    }
    position();
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("resize", position);
      el.close();
    };
  }, [point]);
  useLayoutEffect(() => {
    ref.current
      ?.querySelector("#action-" + selected)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected, query]);
  function choose(a: Action) {
    ref.current?.close();
    close();
    a.run();
  }
  return (
    <dialog
      ref={ref}
      className={
        "p-0 bg-popover border border-edge-strong shadow-[var(--ui-shadow)] overflow-hidden text-fg " +
        (point
          ? "actionMenu fixed inset-auto m-0 w-[220px] rounded-[11px] backdrop:bg-none backdrop:backdrop-blur-none"
          : "palette mt-[clamp(40px,15vh,180px)] mx-auto mb-auto w-[min(560px,92vw)] rounded-2xl [&_kbd]:border [&_kbd]:border-edge [&_kbd]:bg-surface-2")
      }
      aria-label={title}
      onCancel={close}
      onMouseDown={(e) => {
        if (e.target === ref.current) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
          return;
        }
        if (!results.length) return;
        if (
          e.key === "Enter" &&
          !e.nativeEvent.isComposing &&
          !(e.target instanceof HTMLButtonElement && !e.target.id)
        ) {
          e.preventDefault();
          choose(results[selected]);
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          const next =
            (selected + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
            results.length;
          setIndex(next);
          if (point)
            ref.current
              ?.querySelector<HTMLButtonElement>("#action-" + next)
              ?.focus();
        }
      }}
    >
      {!point && (
        <label className="flex items-center px-4 gap-2.5 border-b border-edge h-[52px] text-muted">
          <Search />
          <input
            className="flex-1 outline-0 text-fg"
            autoFocus
            aria-label={title}
            placeholder={title}
            value={query}
            maxLength={onSearch ? 250 : undefined}
            onChange={(e) => {
              setLimit(80);
              setQuery(e.target.value);
              setIndex(0);
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="actions"
            aria-activedescendant={
              results.length ? "action-" + selected : undefined
            }
          />
          <kbd>Esc</kbd>
        </label>
      )}
      <div
        id="actions"
        role={point ? "menu" : "listbox"}
        aria-label={title}
        className="p-[5px] overflow-auto max-h-[min(50vh,400px)] [&_h4]:min-h-7 [&_h4]:px-2.5 [&_h4]:font-medium [&_h4]:text-[11px] [&_p]:text-center [&_p]:text-[13px]"
      >
        {results.map((a, i) => (
          <React.Fragment key={i}>
            {a.group && a.group !== results[i - 1]?.group && <h4>{a.group}</h4>}
            <button
              id={"action-" + i}
              role={point ? "menuitem" : "option"}
              aria-selected={point ? undefined : i === selected}
              tabIndex={point ? 0 : -1}
              className={
                "w-full text-[13px] tracking-[-0.015em] py-[7px] px-2.5 gap-2.5 min-h-[34px] [&_svg]:w-[15px] [&_svg]:h-[15px] [&>span]:truncate [&>kbd]:truncate [&>kbd]:ml-auto [&>kbd]:max-w-[40%] " +
                (a.danger
                  ? "text-danger [&_svg]:text-danger first:mt-0 mt-1 " + (i === selected ? "bg-hover" : "")
                  : i === selected
                    ? "bg-hover text-fg [&_svg]:text-inherit"
                    : "text-fg-soft [&_svg]:text-muted")
              }
              title={a.label}
              onPointerMove={() => setIndex(i)}
              onFocus={() => setIndex(i)}
              onClick={() => choose(a)}
            >
              <a.icon />
              <span>{a.label}</span>
              {a.hint && <kbd>{a.hint}</kbd>}
            </button>
          </React.Fragment>
        ))}
        {limit < matches.length && (
          <button
            className="w-full text-[13px] py-[7px] px-2.5 min-h-[34px] text-fg-soft hover:bg-hover hover:text-fg"
            onClick={() => setLimit(limit + 80)}
          >
            {msg(ru).viewsShowMore}
          </button>
        )}
        {!results.length && <p>{msg(ru).viewsNoMatches}</p>}
      </div>
      {!point && (
        <footer className="flex items-center h-[38px] justify-end text-muted text-[11px] px-[15px] [&_svg]:w-[13px] [&_svg]:ml-2">
          <kbd>↑ ↓</kbd>
          {msg(ru).viewsNavigate}
          <CornerDownLeft />
          {msg(ru).viewsSelect}
        </footer>
      )}
    </dialog>
  );
}
