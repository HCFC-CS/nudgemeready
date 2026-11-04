import React from "react";
import { create, act } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./DateTimeFields", () => ({
  DateTimeFields: () => null
}));

vi.mock("./Text", () => ({
  AppText: ({ children }: { children?: string }) => children ?? null
}));

vi.mock("./NudgeComponents", () => {
  const React = require("react");
  return {
    CategoryChip: ({ label, onPress }: { label: string; onPress?: () => void }) =>
      React.createElement("Pressable", { accessibilityLabel: label, onPress }, React.createElement("Text", null, label))
  };
});

import { PreReminderChips } from "./PreReminderChips";

describe("PreReminderChips", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows event cues and toggles a pre-reminder chip", () => {
    const onChange = vi.fn();
    let renderer: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <PreReminderChips
          kind="event"
          selected={["1 day before"]}
          onChange={onChange}
          customDate=""
          customTime="09:00"
          onCustomDateChange={() => undefined}
          onCustomTimeChange={() => undefined}
        />
      );
    });

    const text = JSON.stringify(renderer!.toJSON());
    expect(text).toContain("Gentle cues before the event");
    const chip = renderer!.root.findByProps({ accessibilityLabel: "1 hour before" });
    act(() => {
      chip.props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(["1 day before", "1 hour before"]);
  });
});
