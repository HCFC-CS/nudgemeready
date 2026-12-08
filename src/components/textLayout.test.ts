import { describe, expect, it } from "vitest";

import { appTextMetrics } from "./Text";

describe("large text layout", () => {
  it("does not pin a line height or a font-size cap on title, section, small, or timer text", () => {
    for (const variant of ["title", "section", "small", "timer"] as const) {
      expect(appTextMetrics[variant]).not.toHaveProperty("lineHeight");
      expect(appTextMetrics[variant]).not.toHaveProperty("maxFontSizeMultiplier");
    }
    expect(appTextMetrics.title.fontSize).toBeGreaterThan(0);
    expect(appTextMetrics.timer.fontSize).toBeGreaterThan(appTextMetrics.title.fontSize);
  });
});
