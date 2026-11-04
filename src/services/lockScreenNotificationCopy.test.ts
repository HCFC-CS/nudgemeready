import { describe, expect, it } from "vitest";

import { lockScreenNotificationCopy, PRIVATE_NOTIFICATION_BODY } from "./lockScreenNotificationCopy";

describe("lockScreenNotificationCopy", () => {
  it("keeps the original title and body when the privacy toggle is off", () => {
    expect(lockScreenNotificationCopy({ hideLockScreenContent: false }, "Dentist", "In one hour")).toEqual({
      title: "Dentist",
      body: "In one hour"
    });
  });

  it("hides nudge text on the lock screen when the privacy toggle is on", () => {
    const copy = lockScreenNotificationCopy({ hideLockScreenContent: true }, "Take evening tablets", "Notes");
    expect(copy.title).toBe("Nudge me Ready");
    expect(copy.body).toBe(PRIVATE_NOTIFICATION_BODY);
  });
});
