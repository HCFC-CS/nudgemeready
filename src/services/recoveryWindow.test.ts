import * as SecureStore from "expo-secure-store";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-local-authentication", () => ({
  AuthenticationType: { FACIAL_RECOGNITION: 2, FINGERPRINT: 1 },
  hasHardwareAsync: async () => false,
  isEnrolledAsync: async () => false,
  supportedAuthenticationTypesAsync: async () => [],
  authenticateAsync: async () => ({ success: false })
}));

import {
  clearRecoveryEmail,
  createEmailResetLink,
  recoveryTokenDecision,
  setRecoveryEmail,
  verifyEmailResetToken
} from "./appSecurity";

describe("recovery window", () => {
  afterEach(async () => {
    await clearRecoveryEmail();
    await SecureStore.deleteItemAsync("nudge.security.resetTokenHash");
    await SecureStore.deleteItemAsync("nudge.security.resetTokenSalt");
    await SecureStore.deleteItemAsync("nudge.security.resetTokenExpires");
  });

  it("treats a past or damaged expiry as closed", () => {
    expect(recoveryTokenDecision("not-a-time")).toBe("invalid");
    expect(recoveryTokenDecision(String(Date.now() - 1000))).toBe("expired");
    expect(recoveryTokenDecision(String(Date.now() + 60_000))).toBe("open");
  });

  it("rejects a wrong token and a second use, and builds a v4 app link", async () => {
    await setRecoveryEmail("person@example.com");
    const reset = await createEmailResetLink();
    expect(reset.appLink.startsWith("nudge-me-v4://recover?t=")).toBe(true);
    expect(reset.webLink.startsWith("https://nudgemeready.app/recover?t=")).toBe(true);
    expect(await verifyEmailResetToken("wrong-token")).toBe(false);
    expect(await verifyEmailResetToken(reset.token)).toBe(true);
    expect(await verifyEmailResetToken(reset.token)).toBe(false);
  });
});
