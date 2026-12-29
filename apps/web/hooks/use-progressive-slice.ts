import { useEffect, useRef, useState } from "react";

export function useProgressiveSlice<T>(
  items: T[],
  resetKey: string,
  step = 60,
) {
  const [limit, setLimit] = useState(step);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLimit(step);
  }, [resetKey, step]);

  const hasMore = items.length > limit;

  useEffect(() => {
    if (!hasMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setLimit((prev) => Math.min(items.length, prev + step));
        }
      },
      { rootMargin: "420px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, items.length, step]);

  return {
    visible: hasMore ? items.slice(0, limit) : items,
    hasMore,
    sentinelRef,
    limit,
    loadMore: () => setLimit((prev) => Math.min(items.length, prev + step)),
  };
}
