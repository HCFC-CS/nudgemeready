import { describe, expect, it } from "vitest";

import { CORE_NUDGE_ACTIONS } from "./coreNudgeActions";
import {
  acceptCaptureSave,
  applyDefaultWhen,
  canQuickSave,
  defaultWhenIso,
  ensureFutureWhen,
  nextAfterQuickCapture,
  planCaptureFinish
} from "./quickCapture";

describe("quickCapture", () => {
  it("saves when there is a title", () => {
    expect(canQuickSave("Take the bins out")).toBe(true);
    expect(canQuickSave("   ")).toBe(false);
  });

  it("opens details for Prepare for something instead of jumping to Nudges", () => {
    expect(canQuickSave("Prepare for ", "Prepare for ")).toBe(false);
    expect(canQuickSave("Prepare for", "Prepare for ")).toBe(false);
    expect(canQuickSave("Prepare for the dentist", "Prepare for ")).toBe(true);
    expect(nextAfterQuickCapture("Prepare for ", "Prepare for ")).toBe("details");
    expect(nextAfterQuickCapture("Prepare for the dentist", "Prepare for ")).toBe("today");
  });

  it("returns a bare remind me to the add page", () => {
    expect(nextAfterQuickCapture("remind me")).toBe("add");
    expect(nextAfterQuickCapture("Remind me")).toBe("add");
    expect(nextAfterQuickCapture("remind me.")).toBe("add");
    expect(nextAfterQuickCapture("remind me to")).toBe("add");
    expect(nextAfterQuickCapture("Remind me to take the bins out")).toBe("today");
    expect(nextAfterQuickCapture("Take the bins out")).toBe("today");
  });

  it("treats other unfinished action prefixes the same way", () => {
    const prefixes = CORE_NUDGE_ACTIONS.filter(
      (action) => action.defaultTitle && /[\s:]$/.test(action.defaultTitle)
    );
    expect(prefixes.some((action) => action.id === "prepare-something")).toBe(true);
    for (const action of prefixes) {
      expect(canQuickSave(action.defaultTitle ?? "", action.defaultTitle)).toBe(false);
    }
  });

  it("picks later today before evening", () => {
    const morning = new Date(2026, 8, 10, 10, 0, 0);
    const iso = defaultWhenIso(morning);
    const at = new Date(iso);
    expect(at.getHours()).toBe(18);
    expect(at.getDate()).toBe(10);
  });

  it("picks tomorrow morning late at night", () => {
    const late = new Date(2026, 8, 10, 22, 0, 0);
    const at = new Date(defaultWhenIso(late));
    expect(at.getDate()).toBe(11);
    expect(at.getHours()).toBe(9);
  });

  it("fills a reminder when no date was given", () => {
    const now = new Date(2026, 8, 10, 11, 0, 0);
    const fields = applyDefaultWhen({}, "reminder", now);
    expect(fields.reminderDate).toBeTruthy();
    expect(new Date(fields.reminderDate!).getTime()).toBeGreaterThan(now.getTime());
  });

  it("keeps a future time", () => {
    const now = new Date(2026, 8, 10, 11, 0, 0);
    const future = new Date(2026, 8, 11, 19, 0, 0).toISOString();
    expect(ensureFutureWhen(future, now)).toBe(future);
  });

  it("adds two hours without dropping the minutes", () => {
    const nearSix = new Date(2026, 8, 10, 17, 40, 30);
    const at = new Date(defaultWhenIso(nearSix));
    expect(at.getHours()).toBe(19);
    expect(at.getMinutes()).toBe(40);

    const evening = new Date(2026, 8, 10, 18, 15, 0);
    const later = new Date(defaultWhenIso(evening));
    expect(later.getHours()).toBe(20);
    expect(later.getMinutes()).toBe(15);
  });

  it("keeps a date the person already gave, even when it is in the past", () => {
    const now = new Date(2026, 8, 10, 11, 0, 0);
    const past = new Date(2020, 0, 1, 15, 0, 0).toISOString();
    const fields = applyDefaultWhen({ reminderDate: past }, "reminder", now);
    expect(fields.reminderDate).toBe(past);
    expect(ensureFutureWhen(past, now)).toBe(past);
  });

  it("does not save a bare remind me, and ignores a second save tap", () => {
    expect(planCaptureFinish("remind me")).toBe("stay");
    expect(planCaptureFinish("Remind me to call mum")).toBe("save");
    const first = acceptCaptureSave(false);
    const second = acceptCaptureSave(first.inFlight);
    expect(first.accepted).toBe(true);
    expect(second.accepted).toBe(false);
  });
});
