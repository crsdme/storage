import type { DragEvent } from "react";
import type {
  Search as SavedSearch,
  SidebarConfig,
  SidebarDefaultBlock,
  SidebarLink,
  SidebarSectionItem,
} from "../../../../packages/contracts";

export type DragPayload = SidebarSectionItem & { fromSectionId?: string };

export function sidebarItemKey(it: SidebarSectionItem) {
  return `${it.kind}:${it.id}`;
}

export function defaultBlockLabel(bk: SidebarDefaultBlock, ru: boolean) {
  if (bk === "smart") return ru ? "Умные списки" : "Smart lists";
  if (bk === "lists") return ru ? "Списки" : "Lists";
  return ru ? "Избранные списки" : "Favorite lists";
}

export function upsertSidebarSeparator(
  cfg: SidebarConfig,
  views: readonly string[],
  mode: { mode: "create" } | { mode: "edit"; item: SidebarSectionItem },
  label: string,
): SidebarConfig {
  const base = cfg.topItems ?? [
    ...views.map((id) => ({ kind: "view" as const, id })),
    { kind: "view" as const, id: "trash" },
  ];
  if (mode.mode === "create") {
    const id = `sep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    return {
      ...cfg,
      topItems: [...base, { kind: "separator", id, ...(label ? { label } : {}) }],
    };
  }
  return {
    ...cfg,
    topItems: base.map((it) =>
      it.kind === "separator" && it.id === mode.item.id
        ? { kind: "separator", id: it.id, ...(label ? { label } : {}) }
        : it,
    ),
  };
}

export function smartKey(s: SavedSearch) {
  return JSON.stringify([s.query, s.filter, s.grid, s.filters ?? null]);
}

export function parseSidebarDrag(e: DragEvent): DragPayload | null {
  const raw = e.dataTransfer.getData("application/x-storage-sidebar-item");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DragPayload;
    if (
      parsed &&
      typeof parsed.id === "string" &&
      ["view", "folder", "smart", "link", "card", "separator"].includes(
        parsed.kind,
      )
    )
      return parsed;
  } catch {
    return null;
  }
  return null;
}

export function openSidebarLink(
  link: SidebarLink,
  ru: boolean,
  onError: (msg: string) => void,
) {
  if (link.kind === "path") {
    if (!window.storageDesktop?.openPath) {
      onError(
        ru
          ? "Открытие локальных путей доступно только в приложении."
          : "Opening local paths is available in the desktop app.",
      );
      return;
    }
    void window.storageDesktop.openPath(link.target).catch((err) => {
      onError(err instanceof Error ? err.message : String(err));
    });
    return;
  }
  const href = /^https?:\/\//i.test(link.target)
    ? link.target
    : `https://${link.target}`;
  if (window.storageDesktop?.openExternal) {
    void window.storageDesktop.openExternal(href).catch((err) => {
      onError(err instanceof Error ? err.message : String(err));
    });
  } else {
    window.open(href, "_blank", "noopener,noreferrer");
  }
}

export function dropItemIntoSection(
  cfg: SidebarConfig,
  sectionId: string,
  payload: DragPayload,
): SidebarConfig {
  const item: SidebarSectionItem = { kind: payload.kind, id: payload.id };
  const nextSections = cfg.sections.map((s) => {
    let nextItems = s.items;
    if (
      payload.fromSectionId &&
      s.id === payload.fromSectionId &&
      s.id !== sectionId
    ) {
      nextItems = nextItems.filter(
        (x) => !(x.kind === item.kind && x.id === item.id),
      );
    }
    if (s.id === sectionId) {
      const exists = nextItems.some(
        (x) => x.kind === item.kind && x.id === item.id,
      );
      if (!exists) nextItems = [...nextItems, item];
    }
    return {
      ...s,
      collapsed: s.id === sectionId ? false : s.collapsed,
      items: nextItems,
    };
  });
  const nextTop = cfg.topItems?.filter(
    (x) => !(x.kind === item.kind && x.id === item.id),
  );
  return {
    ...cfg,
    ...(nextTop !== undefined ? { topItems: nextTop } : {}),
    sections: nextSections,
  };
}

export function upsertSidebarLink(
  cfg: SidebarConfig,
  mode: { mode: "create"; sectionId?: string } | { mode: "edit"; link: SidebarLink },
  patch: Omit<SidebarLink, "id">,
): SidebarConfig {
  if (mode.mode === "create") {
    const id = `lnk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nextLinks = [...cfg.links, { id, ...patch }];
    const nextSections = mode.sectionId
      ? cfg.sections.map((s) =>
          s.id === mode.sectionId
            ? {
                ...s,
                collapsed: false,
                items: [...s.items, { kind: "link" as const, id }],
              }
            : s,
        )
      : cfg.sections;
    return { ...cfg, links: nextLinks, sections: nextSections };
  }
  return {
    ...cfg,
    links: cfg.links.map((l) => (l.id === mode.link.id ? { ...l, ...patch } : l)),
  };
}

export function upsertSidebarSection(
  cfg: SidebarConfig,
  mode: { mode: "create" } | { mode: "edit"; section: { id: string } },
  patch: { name: string; icon?: string; color?: string },
): SidebarConfig {
  if (mode.mode === "create") {
    const id = `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    return { ...cfg, sections: [...cfg.sections, { id, ...patch, items: [] }] };
  }
  return {
    ...cfg,
    sections: cfg.sections.map((s) =>
      s.id === mode.section.id ? { ...s, ...patch } : s,
    ),
  };
}

export function removeSidebarSectionItem(
  cfg: SidebarConfig,
  sectionId: string,
  item: SidebarSectionItem,
): SidebarConfig {
  return {
    ...cfg,
    sections: cfg.sections.map((s) =>
      s.id === sectionId
        ? {
            ...s,
            items: s.items.filter(
              (x) => !(x.kind === item.kind && x.id === item.id),
            ),
          }
        : s,
    ),
  };
}

export function deleteSidebarLink(
  cfg: SidebarConfig,
  linkId: string,
): SidebarConfig {
  return {
    ...cfg,
    topItems: cfg.topItems?.filter(
      (x) => !(x.kind === "link" && x.id === linkId),
    ),
    links: cfg.links.filter((l) => l.id !== linkId),
    sections: cfg.sections.map((s) => ({
      ...s,
      items: s.items.filter((x) => !(x.kind === "link" && x.id === linkId)),
    })),
  };
}
