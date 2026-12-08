import { describe, expect, it } from "vitest";

import { buildAppInviteLink, parseInviteFromUrl } from "./crewInvites";
import { currentAppScheme, parseRecoverToken, schemeForVariant } from "./appLinks";

describe("v4 invite and recovery links", () => {
  it("uses the v4 scheme unless a build says v2 or v3", () => {
    expect(schemeForVariant("v4")).toBe("nudge-me-v4");
    expect(schemeForVariant(undefined)).toBe("nudge-me-v4");
    expect(schemeForVariant("v3")).toBe("nudge-me-v3");
    expect(schemeForVariant("v2")).toBe("nudge-me");
    expect(currentAppScheme()).toBe("nudge-me-v4");
    expect(buildAppInviteLink("invite-1")).toBe("nudge-me-v4://invite/invite-1");
  });

  it("reads invite ids from v4, older schemes, and child paths", () => {
    expect(parseInviteFromUrl("nudge-me-v4://invite/abc").inviteId).toBe("abc");
    expect(parseInviteFromUrl("nudge-me-v3://invite/abc").inviteId).toBe("abc");
    expect(parseInviteFromUrl("nudge-me://invite/abc").inviteId).toBe("abc");
    expect(parseInviteFromUrl("https://nudgemeready.app/invite/abc").inviteId).toBe("abc");
    expect(parseInviteFromUrl("https://www.nudgemeready.app/invite/abc/details").inviteId).toBe("abc");
    expect(parseInviteFromUrl("not a link").inviteId).toBeUndefined();
    expect(parseInviteFromUrl("https://nudgemeready.app/recover?t=abc").inviteId).toBeUndefined();
  });

  it("reads recovery tokens from v4, older schemes, and child paths", () => {
    expect(parseRecoverToken("nudge-me-v4://recover?t=token-1")).toBe("token-1");
    expect(parseRecoverToken("nudge-me-v3://recover?t=token-1")).toBe("token-1");
    expect(parseRecoverToken("nudge-me://recover?t=token-1")).toBe("token-1");
    expect(parseRecoverToken("https://nudgemeready.app/recover?t=token-1")).toBe("token-1");
    expect(parseRecoverToken("https://www.nudgemeready.app/recover/token-1")).toBe("token-1");
    expect(parseRecoverToken("https://nudgemeready.app/invite/abc")).toBeNull();
    expect(parseRecoverToken("not a link")).toBeNull();
  });
});
