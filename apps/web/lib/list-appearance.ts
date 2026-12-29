import {
  Bookmark,
  BookOpen,
  Briefcase,
  Code,
  Flame,
  Folder,
  Heart,
  Home,
  Lightbulb,
  List,
  Rocket,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { getListMetaMap, type ListMeta } from "./ui-state";

export const LIST_ICONS: { id: string; icon: LucideIcon; label: string }[] = [
  { id: "list", icon: List, label: "List" },
  { id: "briefcase", icon: Briefcase, label: "Work" },
  { id: "home", icon: Home, label: "Home" },
  { id: "book", icon: BookOpen, label: "Study" },
  { id: "code", icon: Code, label: "Code" },
  { id: "lightbulb", icon: Lightbulb, label: "Ideas" },
  { id: "heart", icon: Heart, label: "Health" },
  { id: "shopping", icon: ShoppingBag, label: "Shopping" },
  { id: "rocket", icon: Rocket, label: "Projects" },
  { id: "folder", icon: Folder, label: "Folder" },
  { id: "flame", icon: Flame, label: "Urgent" },
  { id: "bookmark", icon: Bookmark, label: "Saved" },
];

export const LIST_COLORS = [
  "",
  "#60a5fa",
  "#34d399",
  "#fbbf24",
  "#f87171",
  "#a78bfa",
  "#f472b6",
  "#38bdf8",
] as const;

const iconById = new Map(LIST_ICONS.map((item) => [item.id, item.icon]));

export function resolveListIcon(iconId?: string): LucideIcon {
  return (iconId && iconById.get(iconId)) || List;
}

export function useListMetaMap(): Record<string, ListMeta> {
  const [map, setMap] = useState(getListMetaMap);
  useEffect(() => {
    const sync = () => setMap(getListMetaMap());
    window.addEventListener("storage:list-meta", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage:list-meta", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return map;
}
