import {
  Bookmark,
  BookOpen,
  Briefcase,
  Calendar,
  Code,
  Columns3,
  Database,
  FileText,
  Flame,
  Folder,
  FolderOpen,
  Globe,
  Heart,
  Home,
  Image,
  Lightbulb,
  List,
  Music,
  Rocket,
  ShoppingBag,
  Sparkles,
  SquareCheckBig,
  Star,
  Sun,
  Terminal,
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
  { id: "terminal", icon: Terminal, label: "Terminal" },
  { id: "globe", icon: Globe, label: "Web" },
  { id: "folder-open", icon: FolderOpen, label: "Local folder" },
  { id: "lightbulb", icon: Lightbulb, label: "Ideas" },
  { id: "heart", icon: Heart, label: "Health" },
  { id: "shopping", icon: ShoppingBag, label: "Shopping" },
  { id: "rocket", icon: Rocket, label: "Projects" },
  { id: "folder", icon: Folder, label: "Folder" },
  { id: "flame", icon: Flame, label: "Urgent" },
  { id: "bookmark", icon: Bookmark, label: "Saved" },
  { id: "star", icon: Star, label: "Star" },
  { id: "sun", icon: Sun, label: "Today" },
  { id: "check-square", icon: SquareCheckBig, label: "Tasks" },
  { id: "columns", icon: Columns3, label: "Board" },
  { id: "file-text", icon: FileText, label: "Notes" },
  { id: "image", icon: Image, label: "Images" },
  { id: "sparkles", icon: Sparkles, label: "Sparkles" },
  { id: "calendar", icon: Calendar, label: "Calendar" },
  { id: "database", icon: Database, label: "Database" },
  { id: "music", icon: Music, label: "Media" },
];

export const LIST_EMOJIS = [
  "🚀",
  "📌",
  "🔥",
  "💡",
  "📚",
  "💼",
  "🏠",
  "🎯",
  "🛠️",
  "📁",
  "🌐",
  "⭐",
  "🎨",
  "🧠",
  "⚡",
  "🎵",
  "🧪",
  "💰",
  "📝",
  "❤️",
] as const;

export const LIST_COLORS = [
  "",
  "#60a5fa",
  "#34d399",
  "#fbbf24",
  "#f87171",
  "#a78bfa",
  "#f472b6",
  "#38bdf8",
  "#fb923c",
  "#a3e635",
] as const;

const iconById = new Map(LIST_ICONS.map((item) => [item.id, item.icon]));

export function extractEmoji(iconId?: string): string | null {
  if (!iconId) return null;
  if (iconId.startsWith("emoji:")) return iconId.slice(6) || null;
  return null;
}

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
