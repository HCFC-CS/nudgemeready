import { describe, expect, it } from "vitest";

import { buildCapturePreview, captureSavedCopy, resolveCaptureSave } from "./capturePreview";

describe("buildCapturePreview", () => {
  it("summarises a dated reminder without inventing a pack", () => {
    const preview = buildCapturePreview("Call the dentist tomorrow morning", []);
    expect(preview.title.toLowerCase()).toMatch(/call.*dentist/);
    expect(preview.inferredWhen).toBe(false);
    expect(preview.whenLabel.toLowerCase()).toMatch(/tomorrow/);
    expect(preview.packId).toBeUndefined();
  });

  it("marks when as inferred if the person did not say a day or time", () => {
    const preview = buildCapturePreview("Order prescription", []);
    expect(preview.inferredWhen).toBe(true);
    expect(preview.whenLabel.length).toBeGreaterThan(0);
  });

  it("links Ready4 Moving only when that pack is installed", () => {
    const without = buildCapturePreview("Book removals 1 October", []);
    const withPack = buildCapturePreview("Book removals 1 October", ["ready4-moving"]);
    expect(without.packId).toBeUndefined();
    expect(withPack.packId).toBe("ready4-moving");
  });

  it("keeps tomorrow morning when the cleaned title is saved", () => {
    const preview = buildCapturePreview("Call dentist tomorrow morning", []);
    const saved = resolveCaptureSave("Call dentist tomorrow morning", preview.title, []);
    expect(saved.title.toLowerCase()).toMatch(/call dentist/);
    expect(saved.title.toLowerCase()).not.toContain("tomorrow");
    const when = saved.suggestedFields.reminderDate || saved.suggestedFields.startDate;
    expect(when).toBeTruthy();
    const at = new Date(when!);
    expect(at.getHours()).toBe(9);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(at.getDate()).toBe(tomorrow.getDate());
  });

  it("shows and saves the same past time the person said", () => {
    const text = "Remind me 1 January 2020 at 3pm to call the bank";
    const preview = buildCapturePreview(text, []);
    expect(preview.needsWhenClarification).toBe(true);
    expect(preview.resolved.suggestedFields.reminderDate).toBe(preview.whenIso);
    const at = new Date(preview.whenIso!);
    expect(at.getFullYear()).toBe(2020);
    expect(at.getHours()).toBe(15);
  });

  it("does not promise a nudge when notifications are off", () => {
    const saved = captureSavedCopy({
      title: "Bins",
      whenLabel: "tomorrow at 6pm",
      whenIso: new Date(Date.now() + 86_400_000).toISOString(),
      pushEnabled: false,
      permissionGranted: false
    });
    expect(saved.canPromise).toBe(false);
    expect(saved.body.toLowerCase()).not.toContain("we’ll nudge you");
    expect(saved.body.toLowerCase()).toContain("notifications are not on");

    const promised = captureSavedCopy({
      title: "Bins",
      whenLabel: "tomorrow at 6pm",
      whenIso: new Date(Date.now() + 86_400_000).toISOString(),
      pushEnabled: true,
      permissionGranted: true
    });
    expect(promised.canPromise).toBe(true);
    expect(promised.body).toContain("We’ll nudge you tomorrow at 6pm");
  });
});
