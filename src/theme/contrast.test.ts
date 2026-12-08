import { describe, expect, it } from "vitest";

import { accentColor } from "../services/ready4PlannerEngine";
import { tabFabColors, tabIconColor, tabIconName } from "../services/tabAppearance";
import { getTypeAccent, getTypeChipColors } from "../services/typeAccent";
import { actionChipColors, brand, colors } from "./theme";

function channelToLinear(value: number) {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string) {
  const normalized = hex.replace("#", "");
  const r = channelToLinear(parseInt(normalized.slice(0, 2), 16));
  const g = channelToLinear(parseInt(normalized.slice(2, 4), 16));
  const b = channelToLinear(parseInt(normalized.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string) {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

describe("action chip contrast", () => {
  it("does not use washed-out baby blue for Save text or fill", () => {
    const save = actionChipColors.save;
    expect(save.color).toBe(brand.babyBlueInk);
    expect(save.color.toLowerCase()).not.toBe(brand.babyBlue.toLowerCase());
    expect(save.backgroundColor.toLowerCase()).not.toBe(brand.babyBlueSoft.toLowerCase());
  });

  it("keeps small ink and warning text readable on ivory and the warning fill", () => {
    expect(colors.background).toBe("#D9D2C9");
    expect(contrastRatio(brand.midnightBlue, brand.warmIvory)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(brand.midnightBlue, brand.ivoryElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(brand.softRoseInk, brand.softRoseMuted)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(brand.softRoseInk, brand.warmIvory)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(brand.charcoal, brand.warmIvory)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.link, brand.warmIvory)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.link, brand.ivoryElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.link, brand.softTaupe)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.link, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(colors.background).toBe("#D9D2C9");
    expect(colors.link).toBe(brand.softGoldInk);
    expect(contrastRatio(brand.softGold, colors.background)).toBeLessThan(3);
    expect(contrastRatio(brand.softGold, colors.card)).toBeLessThan(3);
    expect(contrastRatio(colors.goldInk, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.goldInk, colors.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.goldInk, colors.ivoryElevated)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps tab icons readable on the tab bar and selectable without colour alone", () => {
    const tabBackground = colors.ivoryElevated;
    expect(contrastRatio(tabIconColor(true), tabBackground)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(tabIconColor(false), tabBackground)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.text, tabBackground)).toBeGreaterThanOrEqual(4.5);
    expect(tabIconColor(true)).not.toBe(tabIconColor(false));
    expect(tabIconName("home-outline", false)).toBe("home-outline");
    expect(tabIconName("home-outline", true)).toBe("home");
    expect(tabIconName("notifications-outline", true)).toBe("notifications");
    expect(tabIconName("disc-outline", true)).toBe("disc");
    const resting = tabFabColors(false);
    const selected = tabFabColors(true);
    expect(contrastRatio(resting.foreground, resting.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(selected.foreground, selected.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps reminder, event, and occasion marks readable on ivory and taupe", () => {
    for (const type of ["reminder", "event", "occasion", "special_day"] as const) {
      const mark = getTypeAccent(type);
      const chip = getTypeChipColors(type);
      expect(mark).toBe(brand.softGoldInk);
      expect(contrastRatio(mark, brand.warmIvory)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(mark, brand.softTaupe)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(chip.color, chip.backgroundColor)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(chip.borderColor, chip.backgroundColor)).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps planner pack labels readable on ivory and taupe", () => {
    for (const accent of ["blue", "taupe", "gold", "grey"] as const) {
      const ink = accentColor(accent);
      expect(contrastRatio(ink, brand.warmIvory)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ink, brand.softTaupe)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps Save, Sorted, Later, Ask, and Remove readable on the chip and taupe", () => {
    for (const palette of Object.values(actionChipColors)) {
      expect(contrastRatio(palette.color, palette.backgroundColor)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.color, colors.card)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
