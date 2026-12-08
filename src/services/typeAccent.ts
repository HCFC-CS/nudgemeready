import { brand, colors, taskTypeAccentColors } from "../theme/theme";
import type { NudgeItemType } from "../types/nudge";

export function getTypeAccent(type: NudgeItemType) {
  return taskTypeAccentColors[type] ?? taskTypeAccentColors.task;
}

/** Solid chip colours — no translucent wash that fades labels on taupe cards. */
export function getTypeChipColors(type: NudgeItemType) {
  const accent = getTypeAccent(type);
  const goldMark =
    accent.toLowerCase() === brand.softGold.toLowerCase() ||
    accent.toLowerCase() === brand.softGoldInk.toLowerCase();
  const color = goldMark ? brand.midnightBlue : accent;
  return {
    color,
    borderColor: goldMark ? brand.softGoldInk : color,
    backgroundColor: colors.ivoryElevated
  };
}

export function formatNudgeTypeLabel(type: NudgeItemType) {
  if (type === "subtask") {
    return "Small step";
  }
  if (type === "special_day") {
    return "Occasion";
  }
  return type.replace("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
