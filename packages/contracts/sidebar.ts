export type SidebarLinkKind = "url" | "path";

export type SidebarLink = {
  id: string;
  label: string;
  target: string;
  kind: SidebarLinkKind;
  icon?: string;
  color?: string;
};

export type SidebarSectionItem = {
  kind: "view" | "folder" | "smart" | "link" | "card" | "separator";
  id: string;
  label?: string;
};

export type SidebarDefaultBlock = "smart" | "lists" | "favorites";

export type SidebarGroup = {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  collapsed?: boolean;
  items: SidebarSectionItem[];
};

export type SidebarListMeta = {
  icon?: string;
  color?: string;
};

export type SidebarConfig = {
  topItems?: SidebarSectionItem[];
  hiddenBlocks?: SidebarDefaultBlock[];
  sections: SidebarGroup[];
  links: SidebarLink[];
  pinnedCards: string[];
  listMeta?: Record<string, SidebarListMeta>;
};

export function emptySidebarConfig(): SidebarConfig {
  return { sections: [], links: [], pinnedCards: [] };
}
