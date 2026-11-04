import { describe, expect, it } from "vitest";

import { themePacks } from "../data/readyPacks/cosmetics";
import { contrastRatio, paletteForAppearance } from "./appearances";

describe("appearance palettes", () => {
  it("keeps theme text readable on its background", () => {
    for (const pack of themePacks) {
      const key = pack.content.theme?.appearanceKey;
      const palette = paletteForAppearance(key);
      expect(palette, key).toBeTruthy();
      expect(contrastRatio(palette!.text, palette!.background), key).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette!.mutedText, palette!.background), key).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(palette!.onPrimary, palette!.primary), key).toBeGreaterThanOrEqual(3);
    }
  });

  it("leaves the built-in palette alone for System", () => {
    expect(paletteForAppearance("System")).toBeNull();
    expect(paletteForAppearance(undefined)).toBeNull();
  });
});
