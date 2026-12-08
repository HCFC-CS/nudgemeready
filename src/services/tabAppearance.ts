import { colors } from "../theme/theme";

const FILLED_TAB_ICONS: Record<string, string> = {
  "home-outline": "home",
  "notifications-outline": "notifications",
  "disc-outline": "disc",
  "ellipsis-horizontal": "ellipsis-horizontal-circle"
};

/** Selected tabs use a filled icon as well as a different colour. */
export function tabIconName(icon: string, selected: boolean) {
  if (!selected) {
    return icon;
  }
  return FILLED_TAB_ICONS[icon] ?? icon;
}

export function tabIconColor(selected: boolean) {
  return selected ? colors.goldInk : colors.babyBlueInk;
}

/** Add tab colours. The selected state uses midnight so the label stays readable. */
export function tabFabColors(active: boolean): { background: string; foreground: string } {
  if (active) {
    return { background: colors.midnightBlue, foreground: colors.warmIvory };
  }
  return { background: colors.babyBlue, foreground: colors.midnightBlue };
}
