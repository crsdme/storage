import { useEffect, useRef } from "react";
import type { Card } from "../../../packages/contracts";
import {
  getViewScroll,
  recordRecentCardId,
  saveViewScroll,
} from "../lib/ui-state";

export function useRecentAndScroll(
  view: string,
  selectedId: Card["id"] | null,
) {
  const prevViewRef = useRef(view);

  useEffect(() => {
    if (selectedId) recordRecentCardId(String(selectedId));
  }, [selectedId]);

  useEffect(() => {
    const surface = document.querySelector<HTMLElement>(".surface");
    if (!surface) return;

    if (prevViewRef.current !== view) {
      prevViewRef.current = view;
      const saved = getViewScroll(view);
      requestAnimationFrame(() => {
        surface.scrollTop = saved;
      });
    }

    let timer: number | undefined;
    const onScroll = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        saveViewScroll(view, surface.scrollTop);
      }, 150);
    };

    surface.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      surface.removeEventListener("scroll", onScroll);
      if (timer !== undefined) window.clearTimeout(timer);
      saveViewScroll(view, surface.scrollTop);
    };
  }, [view]);
}
