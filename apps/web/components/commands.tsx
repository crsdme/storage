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
      className={point ? "actionMenu" : "palette"}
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
        <label className="commandInput">
          <Search />
          <input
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
        className="commandList"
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
                (i === selected ? "active " : "") + (a.danger ? "danger" : "")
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
          <button onClick={() => setLimit(limit + 80)}>
            {msg(ru).viewsShowMore}
          </button>
        )}
        {!results.length && <p>{msg(ru).viewsNoMatches}</p>}
      </div>
      {!point && (
        <footer>
          <kbd>↑ ↓</kbd>
          {msg(ru).viewsNavigate}
          <CornerDownLeft />
          {msg(ru).viewsSelect}
        </footer>
      )}
    </dialog>
  );
}
