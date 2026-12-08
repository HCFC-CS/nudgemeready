import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { renderAddNudgeIntentSwift } = require("../../plugins/siriNudgeCaptureSwift.cjs") as {
  renderAddNudgeIntentSwift: (scheme: string) => string;
};

describe("Siri App Intent source", () => {
  const source = renderAddNudgeIntentSwift("nudge-me-v4");

  it("uses the v4 scheme and does not claim the nudge is saved", () => {
    expect(source).toContain('components.scheme = "nudge-me-v4"');
    expect(source).toContain("I'll confirm once it's saved.");
    expect(source).not.toContain("Saved.");
  });

  it("requires the phone to be unlocked and does not change the keychain", () => {
    expect(source).toContain("@available(iOS 16.0, *)");
    expect(source).toContain(".requiresLocalDeviceAuthentication");
    expect(source).toContain("static var openAppWhenRun: Bool = true");
    expect(source).not.toMatch(/AFTER_FIRST_UNLOCK|WHEN_UNLOCKED|kSecAttrAccessible|alwaysAllowed/);
  });

  it("publishes phrases Apple can match, then asks for the words", () => {
    expect(source).toContain("Add a nudge in \\(.applicationName)");
    expect(source).toContain("Remind me in \\(.applicationName)");
    expect(source).not.toContain("\\(\\.$reminder)");
    expect(source).toContain("What should I remember?");
    expect(source).toContain("Morning or evening?");
  });

  it("rejects a scheme that could break the generated Swift", () => {
    expect(() => renderAddNudgeIntentSwift('nudge"; import')).toThrow(/scheme/i);
  });
});
