import { describe, expect, it } from "vitest";

import { decorativePress, pressFeedback } from "./pressFeedback";

describe("press feedback", () => {
  it("keeps a visible press and drops the scale when Reduce Motion is on", () => {
    expect(pressFeedback(false, true)).toBeNull();
    expect(pressFeedback(true, true)).toEqual({ opacity: 0.88 });
    expect(pressFeedback(true, false)).toEqual({ opacity: 0.88, transform: [{ scale: 0.98 }] });
  });

  it("strips a decorative scale from an existing press style", () => {
    const style = { opacity: 0.8, transform: [{ scale: 0.96 }] };
    expect(decorativePress(style, true)).toEqual({ opacity: 0.8 });
    expect(decorativePress(style, false)).toBe(style);
    expect(decorativePress(false, true)).toBeNull();
  });
});
