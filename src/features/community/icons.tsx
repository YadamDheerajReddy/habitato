import {
  Armchair, ArrowUpDown, Bug, Building2, CircleHelp, Droplets, Flame, HandHeart, Hammer, PaintRoller, Shield, Sparkles, SquareParking, Trash2,
  TreePine, Utensils, Volume2, Wifi, Zap, type LucideIcon,
} from "lucide-react";

const icons = {
  droplets: Droplets, zap: Zap, "arrow-up-down": ArrowUpDown, shield: Shield, sparkles: Sparkles, wifi: Wifi, "volume-2": Volume2,
  "square-parking": SquareParking, utensils: Utensils, armchair: Armchair, "circle-help": CircleHelp, "hand-heart": HandHeart, hammer: Hammer,
  "tree-pine": TreePine, bug: Bug, flame: Flame, "trash-2": Trash2, "paint-roller": PaintRoller, "building-2": Building2,
} satisfies Record<string, LucideIcon>;

export type CategoryIconName = keyof typeof icons;
export const CATEGORY_ICONS = Object.keys(icons) as [CategoryIconName, ...CategoryIconName[]];

export function CategoryIcon({ name, className = "size-5 shrink-0" }: { name: string; className?: string }) {
  const Icon = icons[name as CategoryIconName] ?? CircleHelp;
  return <Icon aria-hidden="true" className={className} />;
}
