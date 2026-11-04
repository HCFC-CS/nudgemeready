import { describe, expect, it } from "vitest";

import { READY4_PLANNER_CONFIGS } from "./ready4PlannerConfigs";

const PREVIOUSLY_THIN = [
  "ready4-appointments",
  "ready4-wellbeing",
  "ready4-family",
  "ready4-shopping",
  "ready4-medication",
  "ready4-independence",
  "ready4-digital-life",
  "ready4-emergencies"
];

describe("Ready 4 planner depth", () => {
  it("gives every content planner at least two sections", () => {
    for (const config of READY4_PLANNER_CONFIGS) {
      expect(config.plannerSections.length, config.packId).toBeGreaterThanOrEqual(2);
    }
  });

  it("gives the previously single-section planners three sections", () => {
    for (const packId of PREVIOUSLY_THIN) {
      const config = READY4_PLANNER_CONFIGS.find((entry) => entry.packId === packId);
      expect(config?.plannerSections.length, packId).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps medication planner copy organisational", () => {
    const medication = READY4_PLANNER_CONFIGS.find((entry) => entry.packId === "ready4-medication");
    const text = JSON.stringify(medication).toLowerCase();
    expect(text).not.toMatch(/\bdose\b|\bmg\b|take \d|prescribe/);
    expect(text).toMatch(/clinician/);
  });
});
