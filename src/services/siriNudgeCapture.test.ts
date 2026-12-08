import { describe, expect, it } from "vitest";

import { createNudgeeActor } from "./itemPermissions";
import { createItem } from "./nudgeItems";
import {
  hasAmbiguousClock,
  parseSiriNudgeUrl,
  planSiriNudgeCapture,
  siriFollowUpStillNeeded,
  siriItemFromPlan,
  SIRI_ASK_CLOCK,
  SIRI_ASK_TIME,
  SIRI_ASK_TITLE,
  SIRI_ALREADY_SAVED_CONFIRMATION,
  SIRI_SAVED_CONFIRMATION
} from "./siriNudgeCapture";

const actor = createNudgeeActor({ name: "Helen" });
const now = new Date(2026, 10, 4, 10, 0, 0);

describe("parseSiriNudgeUrl", () => {
  it("reads the v4 Siri link", () => {
    expect(parseSiriNudgeUrl("nudge-me-v4://siri-nudge?id=abc&text=Call%20mum")).toEqual({
      invocationId: "abc",
      utterance: "Call mum"
    });
  });

  it("reads the path React Navigation keeps after the scheme", () => {
    expect(parseSiriNudgeUrl("siri-nudge?id=abc&text=Call%20mum")).toEqual({
      invocationId: "abc",
      utterance: "Call mum"
    });
  });

  it("ignores other links and a capture with no id", () => {
    expect(parseSiriNudgeUrl("nudge-me-v4://invite/abc")).toBeNull();
    expect(parseSiriNudgeUrl("nudge-me-v4://siri-nudge?text=Call%20mum")).toBeNull();
  });
});

describe("planSiriNudgeCapture", () => {
  it("asks when the phrase names no thing to remember", () => {
    const plan = planSiriNudgeCapture({ invocationId: "1", utterance: "Remind me" }, [], actor, now);
    expect(plan).toMatchObject({ action: "ask", question: SIRI_ASK_TITLE });
  });

  it("asks instead of guessing morning or evening", () => {
    expect(hasAmbiguousClock("Call the dentist at 3")).toBe(true);
    expect(hasAmbiguousClock("Call the dentist at 3pm")).toBe(false);
    expect(hasAmbiguousClock("Call the dentist at 3 in the evening")).toBe(false);
    const plan = planSiriNudgeCapture(
      { invocationId: "1", utterance: "Remind me to call the dentist at 3" },
      [],
      actor,
      now
    );
    expect(plan).toMatchObject({ action: "ask", question: SIRI_ASK_CLOCK });
  });

  it("asks for a time when a day was named and a clock was not", () => {
    const plan = planSiriNudgeCapture(
      { invocationId: "1", utterance: "Remind me to call the dentist tomorrow" },
      [],
      actor,
      now
    );
    expect(plan).toMatchObject({ action: "ask", question: SIRI_ASK_TIME });
  });

  it("saves a core nudge with the spoken time and no pack", () => {
    const plan = planSiriNudgeCapture(
      { invocationId: "siri-1", utterance: "Remind me to call mum tomorrow at 3pm" },
      [],
      actor,
      now
    );
    expect(plan.action).toBe("save");
    if (plan.action !== "save") {
      return;
    }
    expect(plan.confirmation).toBe(SIRI_SAVED_CONFIRMATION);
    expect(plan.item.sourcePackId).toBeUndefined();
    expect(plan.item.title).toMatch(/call mum/i);
    const saved = siriItemFromPlan(plan.item, now);
    expect(saved.id).toBe("siri-1");
    expect(saved.siriInvocationId).toBe("siri-1");
    expect(saved.sourcePackId).toBeUndefined();
    expect(saved.reminderDate).toBeDefined();
    const when = new Date(saved.reminderDate!);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(when.getFullYear()).toBe(tomorrow.getFullYear());
    expect(when.getMonth()).toBe(tomorrow.getMonth());
    expect(when.getDate()).toBe(tomorrow.getDate());
    expect(when.getHours()).toBe(15);
  });

  it("keeps 3 in the evening as 3pm", () => {
    const plan = planSiriNudgeCapture(
      { invocationId: "3", utterance: "Remind me to call the dentist at 3 in the evening" },
      [],
      actor,
      now
    );
    expect(plan.action).toBe("save");
    if (plan.action !== "save") {
      return;
    }
    const when = new Date(siriItemFromPlan(plan.item, now).reminderDate!);
    expect(when.getHours()).toBe(15);
    expect(siriFollowUpStillNeeded(SIRI_ASK_CLOCK, "Remind me to call the dentist at 3")).toBe(true);
    expect(siriFollowUpStillNeeded(SIRI_ASK_CLOCK, "Remind me to call the dentist at 3 in the evening")).toBe(false);
  });

  it("does not invent a time when none was spoken", () => {
    const plan = planSiriNudgeCapture({ invocationId: "2", utterance: "Remind me to call mum" }, [], actor, now);
    expect(plan.action).toBe("save");
    if (plan.action !== "save") {
      return;
    }
    expect(plan.item.reminderDate).toBeUndefined();
    expect(plan.item.dueDate).toBeUndefined();
  });

  it("does not save the same Siri request twice", () => {
    const existing = createItem(
      {
        id: "siri-1",
        title: "Call mum",
        type: "reminder",
        siriInvocationId: "siri-1"
      },
      now
    );
    const plan = planSiriNudgeCapture(
      { invocationId: "siri-1", utterance: "Remind me to call mum" },
      [existing],
      actor,
      now
    );
    expect(plan).toEqual({ action: "duplicate", confirmation: SIRI_ALREADY_SAVED_CONFIRMATION });
  });
});
