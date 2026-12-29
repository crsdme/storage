import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

export function VirtualList<T>({
  items,
  estimateSize = 54,
  threshold = 60,
  overscan = 10,
  className,
  getKey,
  renderItem,
}: {
  items: readonly T[];
  estimateSize?: number;
  threshold?: number;
  overscan?: number;
  className?: string;
  getKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  if (items.length <= threshold) {
    return (
      <div className={className}>
        {items.map((item, idx) => (
          <div key={getKey(item, idx)}>{renderItem(item, idx)}</div>
        ))}
      </div>
    );
  }
  return (
    <VirtualizedInner
      items={items}
      estimateSize={estimateSize}
      overscan={overscan}
      className={className}
      getKey={getKey}
      renderItem={renderItem}
    />
  );
}

function VirtualizedInner<T>({
  items,
  estimateSize,
  overscan,
  className,
  getKey,
  renderItem,
}: {
  items: readonly T[];
  estimateSize: number;
  overscan: number;
  className?: string;
  getKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const found = hostRef.current?.closest(".scroll");
    if (found instanceof HTMLElement) setScrollEl(found);
  }, []);

  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollEl,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey: (index) => getKey(items[index], index),
  });

  if (!scrollEl) {
    return (
      <div ref={hostRef} className={className}>
        {items.slice(0, 40).map((item, idx) => (
          <div key={getKey(item, idx)}>{renderItem(item, idx)}</div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={className}
      style={{ position: "relative", height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((vRow) => {
        const item = items[vRow.index];
        return (
          <div
            key={vRow.key}
            data-index={vRow.index}
            ref={virtualizer.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${vRow.start}px)`,
            }}
          >
            {renderItem(item, vRow.index)}
          </div>
        );
      })}
    </div>
  );
}
