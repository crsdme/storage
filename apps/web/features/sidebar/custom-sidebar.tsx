import { msg, t } from "../../locales";
import {
  Eye,
  Link2 as LinkIcon,
  Minus as MinusIcon,
  Plus as PlusIcon,
} from "lucide-react";
import React, { useEffect, useMemo, useState, type DragEvent } from "react";
import {
  emptySidebarConfig,
  type Card,
  type Folder as FolderRow,
  type Preferences,
  type Search as SavedSearch,
  type SidebarConfig,
  type SidebarGroup,
  type SidebarLink,
  type SidebarSectionItem,
} from "../../../../packages/contracts";
import { Actions } from "../../components/commands";
import { useLibrary } from "../../contexts/library-context";
import type { useLibraryDrag } from "../../hooks/library-drag";
import { live } from "../../lib/api";
import { useListMetaMap } from "../../lib/list-appearance";
import { getSmartListMetaMap } from "../../lib/ui-state";
import { PinnedCardsBlock, StandaloneLinksBlock } from "./sidebar-blocks";
import {
  defaultBlockLabel,
  deleteSidebarLink,
  dropItemIntoSection,
  openSidebarLink,
  parseSidebarDrag,
  removeSidebarSectionItem,
  smartKey,
  upsertSidebarLink,
  upsertSidebarSection,
  upsertSidebarSeparator,
} from "./sidebar-helpers";
import {
  LinkEditorModal,
  SectionEditorModal,
  SeparatorEditorModal,
} from "./sidebar-modals";
import type { SidebarMenuState } from "./sidebar-section-item";
import { SidebarSectionsBlock } from "./sidebar-sections";
import { SidebarTopNav } from "./sidebar-top-nav";

export function CustomSidebar({
  ru,
  views,
  viewOrder,
  icons,
  labels,
  prefs,
  items,
  folders,
  searches,
  view,
  searching,
  writing,
  busy,
  pendingProposals,
  focusBadge,
  taskBadges,
  matches,
  drag,
  searchLabel,
  onGo,
  onOpenSearch,
  addTriggerRef,
}: {
  ru: boolean;
  views: readonly string[];
  viewOrder?: readonly string[];
  icons: readonly React.ComponentType[];
  labels: readonly string[];
  prefs: Preferences;
  items: Card[];
  folders: FolderRow[];
  searches: SavedSearch[];
  view: string;
  searching: boolean;
  writing: boolean;
  busy: boolean;
  pendingProposals?: number;
  focusBadge?: string | null;
  taskBadges?: Map<string, number>;
  matches: (card: Card, view: string) => boolean;
  drag: ReturnType<typeof useLibraryDrag>;
  searchLabel: (s: SavedSearch) => string;
  onGo: (key: string) => void;
  onOpenSearch: (s: SavedSearch) => void;
  addTriggerRef?: React.MutableRefObject<
    ((e: React.MouseEvent) => void) | null
  >;
}) {
  const c = useLibrary();
  const cfg = c.db.sidebarConfig ?? emptySidebarConfig();
  const listMeta = useListMetaMap();
  const smartMeta = getSmartListMetaMap();
  const [sectionModal, setSectionModal] = useState<
    { mode: "create" } | { mode: "edit"; section: SidebarGroup } | null
  >(null);
  const [linkModal, setLinkModal] = useState<
    | { mode: "create"; sectionId?: string }
    | { mode: "edit"; link: SidebarLink }
    | null
  >(null);
  const [sepModal, setSepModal] = useState<
    { mode: "create" } | { mode: "edit"; item: SidebarSectionItem } | null
  >(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [menu, setMenu] = useState<SidebarMenuState | null>(null);

  function saveConfig(next: SidebarConfig) {
    if (live) void c.change("saveSidebarConfig", { config: next });
    else c.save({ ...c.db, sidebarConfig: next });
  }

  const cardById = useMemo(() => new Map(items.map((x) => [String(x.id), x])), [items]);
  const folderById = useMemo(() => new Map(folders.map((f) => [f[0], f])), [folders]);
  const searchByKey = useMemo(() => new Map(searches.map((s) => [smartKey(s), s])), [searches]);
  const linkById = useMemo(() => new Map(cfg.links.map((l) => [l.id, l])), [cfg.links]);
  const assignedLinkIds = useMemo(() => {
    const set = new Set<string>();
    for (const it of cfg.topItems ?? []) if (it.kind === "link") set.add(it.id);
    for (const s of cfg.sections) {
      for (const it of s.items) if (it.kind === "link") set.add(it.id);
    }
    return set;
  }, [cfg.sections, cfg.topItems]);
  const pinnedCards = useMemo(
    () =>
      cfg.pinnedCards
        .map((id) => cardById.get(id))
        .filter((x): x is Card => !!x),
    [cfg.pinnedCards, cardById],
  );
  const standaloneLinks = useMemo(
    () => cfg.links.filter((l) => !assignedLinkIds.has(l.id)),
    [cfg.links, assignedLinkIds],
  );

  useEffect(() => {
    if (!addTriggerRef) return;
    addTriggerRef.current = (e: React.MouseEvent) => {
      e.preventDefault();
      const box = e.currentTarget.getBoundingClientRect();
      const hiddenBlocks = cfg.hiddenBlocks ?? [];
      setMenu({
        title: msg(ru).sidebarCustomizeSidebar,
        point: {
          left: box.left,
          top: box.bottom + 6,
          anchorTop: box.top,
          anchorRight: box.right,
        },
        actions: [
          {
            icon: MinusIcon,
            label: msg(ru).sidebarAddSeparator,
            run: () => {
              setSepModal({ mode: "create" });
              setMenu(null);
            },
          },
          {
            icon: PlusIcon,
            label: msg(ru).sidebarNewSection,
            run: () => {
              setSectionModal({ mode: "create" });
              setMenu(null);
            },
          },
          {
            icon: LinkIcon,
            label: msg(ru).sidebarAddLinkUrlFolder,
            run: () => {
              setLinkModal({ mode: "create" });
              setMenu(null);
            },
          },
          ...hiddenBlocks.map((bk) => ({
            icon: Eye,
            label: `${msg(ru).sidebarShow}: ${defaultBlockLabel(bk, ru)}`,
            run: () => {
              saveConfig({
                ...cfg,
                hiddenBlocks: hiddenBlocks.filter((x) => x !== bk),
              });
              setMenu(null);
            },
          })),
        ],
      });
    };
    return () => {
      addTriggerRef.current = null;
    };
  }, [addTriggerRef, ru, cfg]);

  const openLink = (link: SidebarLink) => openSidebarLink(link, ru, c.setError);

  function dropIntoSection(sectionId: string, e: DragEvent) {
    e.preventDefault();
    setDropTarget(null);
    const payload = parseSidebarDrag(e);
    if (!payload) return;
    saveConfig(dropItemIntoSection(cfg, sectionId, payload));
  }

  function dropIntoPinned(e: DragEvent) {
    e.preventDefault();
    setDropTarget(null);
    const payload = parseSidebarDrag(e);
    if (!payload || payload.kind !== "card") return;
    if (cfg.pinnedCards.includes(payload.id)) return;
    saveConfig({ ...cfg, pinnedCards: [payload.id, ...cfg.pinnedCards] });
  }

  const removeItemFromSection = (
    sectionId: string,
    item: SidebarSectionItem,
  ) => saveConfig(removeSidebarSectionItem(cfg, sectionId, item));

  const deleteLink = (linkId: string) =>
    saveConfig(deleteSidebarLink(cfg, linkId));

  function confirmDeleteLink(id: string) {
    const link = cfg.links.find((l) => l.id === id);
    c.ask({ title: msg(ru).confirmDeleteLinkTitle, message: t(ru, "confirmDeleteLinkBody", { name: link?.label ?? "" }), action: msg(ru).delete, trash: true, accept: () => deleteLink(id) });
  }

  return (
    <>
      <SidebarTopNav
        ru={ru}
        cfg={cfg}
        views={views}
        viewOrder={viewOrder}
        icons={icons}
        labels={labels}
        prefs={prefs}
        view={view}
        searching={searching}
        writing={writing}
        busy={busy}
        items={items}
        pendingProposals={pendingProposals}
        focusBadge={focusBadge}
        taskBadges={taskBadges}
        matches={matches}
        drag={drag}
        folderById={folderById}
        searchByKey={searchByKey}
        cardById={cardById}
        linkById={linkById}
        listMeta={listMeta}
        smartMeta={smartMeta}
        searchLabel={searchLabel}
        onGo={onGo}
        onEditFolder={(key) => c.folderEditor(key)}
        onOpenSearch={onOpenSearch}
        onOpenCard={c.openRelated}
        onOpenLink={openLink}
        onEditLink={(link) => setLinkModal({ mode: "edit", link })}
        onDeleteLink={deleteLink}
        onTogglePref={c.togglePref}
        onSaveConfig={saveConfig}
        onCreateSection={() => setSectionModal({ mode: "create" })}
        onAddLink={() => setLinkModal({ mode: "create" })}
        onAddSeparator={() => setSepModal({ mode: "create" })}
        onEditSeparator={(item) => setSepModal({ mode: "edit", item })}
        onMenu={setMenu}
      />
      <PinnedCardsBlock
        ru={ru}
        cards={pinnedCards}
        writing={writing}
        isOver={dropTarget === "__pinned__"}
        onDragOver={(e) => {
          if (
            e.dataTransfer.types.includes("application/x-storage-sidebar-item")
          ) {
            e.preventDefault();
            setDropTarget("__pinned__");
          }
        }}
        onDragLeave={() => {
          if (dropTarget === "__pinned__") setDropTarget(null);
        }}
        onDrop={dropIntoPinned}
        onOpenCard={c.openRelated}
        onUnpin={(id) =>
          saveConfig({
            ...cfg,
            pinnedCards: cfg.pinnedCards.filter((x) => x !== id),
          })
        }
        onMenu={setMenu}
      />
      <SidebarSectionsBlock
        ru={ru}
        sections={cfg.sections}
        writing={writing}
        view={view}
        searching={searching}
        views={views}
        icons={icons}
        labels={labels}
        dropTarget={dropTarget}
        folderById={folderById}
        searchByKey={searchByKey}
        cardById={cardById}
        linkById={linkById}
        listMeta={listMeta}
        smartMeta={smartMeta}
        searchLabel={searchLabel}
        taskBadges={taskBadges}
        onSetDropTarget={setDropTarget}
        onDropIntoSection={dropIntoSection}
        onEditSection={(section) => setSectionModal({ mode: "edit", section })}
        onDeleteSection={(id) => {
          const sec = cfg.sections.find((s) => s.id === id);
          c.ask({ title: msg(ru).confirmDeleteSectionTitle, message: t(ru, "confirmDeleteSectionBody", { name: sec?.name ?? "" }), action: msg(ru).delete, trash: true, accept: () => saveConfig({ ...cfg, sections: cfg.sections.filter((s) => s.id !== id) }) });
        }}
        onToggleCollapse={(id) => saveConfig({ ...cfg, sections: cfg.sections.map((s) => (s.id === id ? { ...s, collapsed: !s.collapsed } : s)) })}
        onAddLinkToSection={(sectionId) => setLinkModal({ mode: "create", sectionId })}
        onOpenFolder={onGo}
        onEditFolder={(key) => c.folderEditor(key)}
        onOpenSearch={onOpenSearch}
        onOpenCard={c.openRelated}
        onOpenLink={openLink}
        onRemoveFromSection={removeItemFromSection}
        onHideView={(vk) => c.togglePref(`hide:${vk}` as keyof Preferences)}
        onEditLink={(link) => setLinkModal({ mode: "edit", link })}
        onDeleteLink={confirmDeleteLink}
        onMenu={setMenu}
      />
      <StandaloneLinksBlock
        ru={ru}
        links={standaloneLinks}
        writing={writing}
        onAddLink={() => setLinkModal({ mode: "create" })}
        onOpenLink={openLink}
        onEditLink={(link) => setLinkModal({ mode: "edit", link })}
        onDeleteLink={confirmDeleteLink}
        onMenu={setMenu}
      />
      {menu && (
        <Actions
          ru={ru}
          title={menu.title}
          point={menu.point}
          close={() => setMenu(null)}
          actions={menu.actions}
        />
      )}
      {sectionModal && (
        <SectionEditorModal
          ru={ru}
          initial={
            sectionModal.mode === "edit" ? sectionModal.section : undefined
          }
          onClose={() => setSectionModal(null)}
          onSave={(patch) =>
            saveConfig(upsertSidebarSection(cfg, sectionModal, patch))
          }
        />
      )}
      {linkModal && (
        <LinkEditorModal
          ru={ru}
          initial={linkModal.mode === "edit" ? linkModal.link : undefined}
          onClose={() => setLinkModal(null)}
          onSave={(patch) => saveConfig(upsertSidebarLink(cfg, linkModal, patch))}
        />
      )}
      {sepModal && (
        <SeparatorEditorModal
          ru={ru}
          initialLabel={
            sepModal.mode === "edit" ? (sepModal.item.label ?? "") : undefined
          }
          onClose={() => setSepModal(null)}
          onSave={(label) =>
            saveConfig(upsertSidebarSeparator(cfg, views, sepModal, label))
          }
        />
      )}
    </>
  );
}
