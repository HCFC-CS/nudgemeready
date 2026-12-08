import { describe, expect, it } from "vitest";

import { notificationAccessCopy } from "./notificationAccess";

describe("notification access copy", () => {
  it("does not treat a saved nudge as a delivered reminder", () => {
    const granted = notificationAccessCopy("granted", true);
    expect(granted.detail.toLowerCase()).toContain("not a guarantee");
    expect(notificationAccessCopy("denied", false).action).toBe("settings");
    expect(notificationAccessCopy("denied", false).detail).toContain("won’t ask again");
    expect(notificationAccessCopy("undetermined", false).action).toBe("request");
    expect(notificationAccessCopy("unavailable", false).status).toContain("aren’t available");
  });
});
