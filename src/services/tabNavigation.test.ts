import { describe, expect, it } from "vitest";

import { resolveActiveTab } from "./tabNavigation";

describe("resolveActiveTab", () => {
  it("reads the highlighted tab from the tab navigator itself", () => {
    expect(
      resolveActiveTab({
        index: 2,
        routes: [
          { name: "Home" },
          { name: "Today" },
          { name: "Capture" },
          { name: "More" },
          { name: "Focus" }
        ]
      })
    ).toBe("Capture");
  });

  it("reads the highlighted tab from a stack that contains Tabs", () => {
    expect(
      resolveActiveTab({
        index: 1,
        routes: [
          {
            name: "Tabs",
            state: {
              index: 1,
              routes: [{ name: "Home" }, { name: "Today" }, { name: "Capture" }, { name: "More" }, { name: "Focus" }]
            }
          },
          { name: "Settings" }
        ]
      })
    ).toBe("Today");
  });

  it("treats Tabs with no nested state as Home", () => {
    expect(resolveActiveTab({ index: 0, routes: [{ name: "Tabs" }] })).toBe("Home");
  });
});
