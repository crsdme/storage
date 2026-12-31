import {
  AlignLeft,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckSquare,
  CircleChevronDown,
  Folder,
  Hash,
  Link2,
  List,
  Palette,
  Paperclip,
  type LucideIcon,
} from "lucide-react";
import type { PropertyDefinition, PropertyType } from "../../../packages/contracts";
import { extractEmoji, resolveListIcon } from "./list-appearance";

export const PROPERTY_TYPE_DEFAULTS: Record<
  PropertyType,
  { icon: LucideIcon; color?: string }
> = {
  text: { icon: AlignLeft },
  number: { icon: Hash, color: "#38bdf8" },
  checkbox: { icon: CheckSquare, color: "#34d399" },
  select: { icon: CircleChevronDown, color: "#60a5fa" },
  multi_select: { icon: List, color: "#a78bfa" },
  date: { icon: CalendarDays, color: "#60a5fa" },
  url: { icon: Link2, color: "#38bdf8" },
  relation: { icon: ArrowUpRight, color: "#f472b6" },
  list: { icon: Folder, color: "#fbbf24" },
  files: { icon: Paperclip, color: "#94a3b8" },
  color: { icon: Palette, color: "#fb923c" },
  reminder: { icon: Bell, color: "#fbbf24" },
};

export function resolvePropertyVisual(prop: Pick<PropertyDefinition, "type" | "icon" | "color">): {
  emoji: string | null;
  Icon: LucideIcon;
  color?: string;
} {
  const def = PROPERTY_TYPE_DEFAULTS[prop.type] ?? { icon: AlignLeft };
  const emoji = extractEmoji(prop.icon);
  const Icon = prop.icon && !emoji ? resolveListIcon(prop.icon) : def.icon;
  const color = prop.color !== undefined ? (prop.color || undefined) : def.color;
  return { emoji, Icon, color };
}
