import { describe, expect, it } from "vitest";

import {
  applyInviteToken,
  assessInviteToken,
  buildAppInviteLink,
  buildInviteDraft,
  decodeSharedInvitePayload,
  getEmailInviteCopy,
  getSmsInviteCopy
} from "./crewInvites";
import { createEmptyCrewStore, type CrewStoreState } from "../data/mockCrewData";
import type { CrewInvitation } from "../types/crew";
import { recoveryAppLink, recoveryWebLink, parseRecoverToken } from "./appLinks";

describe("crew invites", () => {
  it("keeps invite links short", () => {
    const invite = buildInviteDraft({
      inviteId: "inv-1",
      invitedByName: "Alex",
      targetProfileName: "Sam",
      method: "whatsapp",
      roles: ["anchor"],
      invitedByUserId: "user-1",
      targetCrewId: "crew-1",
      targetProfileId: "profile-1",
      membershipId: "mem-1"
    });

    expect(invite.inviteLink.length).toBeLessThan(500);
    expect(invite.inviteLink.startsWith("https://nudgemeready.app/invite/inv-1?d=")).toBe(true);

    const token = new URL(invite.inviteLink).searchParams.get("d");
    expect(token).toBeTruthy();
    const decoded = decodeSharedInvitePayload(token!);
    expect(decoded?.invitation.id).toBe("inv-1");
    expect(decoded?.targetProfile.name).toBe("Sam");
    expect(decoded?.invitation.proposedRoles).toEqual(["anchor"]);
    expect(invite.integritySecret).toBeTruthy();
  });

  it("does not grant a role from an unverified remote link", () => {
    const invite = sampleInvite();
    const token = tokenFrom(invite);
    const empty = createEmptyCrewStore("Alex");
    const applied = applyInviteToken(empty, token);
    expect(applied.assessment.status).toBe("unverified");
    expect(applied.store).toBe(empty);
    expect(applied.store.invitations).toHaveLength(0);
    expect(applied.store.memberships).toHaveLength(0);
    expect(applied.store.profiles.some((profile) => profile.id === "profile-1")).toBe(false);
  });

  it("keeps share copy to two short lines", () => {
    const invite = buildInviteDraft({
      inviteId: "inv-2",
      invitedByName: "Alex",
      targetProfileName: "Sam",
      method: "sms",
      roles: ["guardian"],
      invitedByUserId: "user-1",
      targetCrewId: "crew-1",
      targetProfileId: "profile-1",
      membershipId: "mem-2"
    });
    const sms = getSmsInviteCopy(invite);
    const email = getEmailInviteCopy(invite);

    expect(sms.split("\n")).toHaveLength(2);
    expect(email.body.split("\n").length).toBeLessThanOrEqual(4);
    expect(sms).not.toMatch(/Crew Supporter Terms/);
    expect(email.body).not.toMatch(/peace of mind/);
  });

  it("still reads older full payloads", () => {
    const legacy = {
      v: 1 as const,
      invitation: {
        id: "old-1",
        invitedByUserId: "user-1",
        invitedByName: "Alex",
        inviteMethod: "link" as const,
        inviteLink: "https://nudgemeready.app/invite/old-1",
        targetCrewId: "crew-1",
        targetProfileId: "profile-1",
        targetProfileName: "Sam",
        membershipId: "mem-old",
        proposedRoles: ["observer" as const],
        proposedPermissions: {
          viewNudges: true,
          createNudges: false,
          editNudges: false,
          completeNudges: false,
          viewMedicationNudges: false,
          viewFinancialNudges: false,
          viewWellbeingCheckIns: false,
          viewTravelNudges: false,
          viewLocationNudges: false,
          receiveMissedNudgeAlerts: false,
          receiveEscalationAlerts: false,
          inviteCrewMembers: false,
          manageRoles: false,
          manageBilling: false,
          accessOrganisationDashboard: false,
          exportReports: false,
          viewAuditLog: false,
          sendEncouragement: false,
          viewProgress: false,
          addProfessionalNotes: false
        },
        proposedConsents: [],
        status: "sent" as const,
        expiresAt: "2030-01-01T00:00:00.000Z",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z"
      },
      targetProfile: { id: "profile-1", name: "Sam" },
      crew: { id: "crew-1", name: "Sam's Crew", supportedProfileId: "profile-1" }
    };
    const token = Buffer.from(JSON.stringify(legacy), "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const decoded = decodeSharedInvitePayload(token);
    expect(decoded?.invitation.id).toBe("old-1");
    const empty = createEmptyCrewStore();
    const applied = applyInviteToken(empty, token);
    expect(applied.assessment.status).toBe("unverified");
    expect(applied.store).toBe(empty);
  });
});

function sampleInvite(roles: CrewInvitation["proposedRoles"] = ["anchor"]) {
  return buildInviteDraft({
    inviteId: "inv-trust",
    invitedByName: "Alex",
    targetProfileName: "Sam",
    method: "link",
    roles,
    invitedByUserId: "user-1",
    targetCrewId: "crew-1",
    targetProfileId: "profile-1",
    membershipId: "mem-trust"
  });
}

function tokenFrom(invite: CrewInvitation) {
  const token = new URL(invite.inviteLink).searchParams.get("d");
  if (!token) {
    throw new Error("missing invite token");
  }
  return token;
}

function rewriteToken(token: string, change: (compact: Record<string, unknown>) => void) {
  const json = Buffer.from(token.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  const compact = JSON.parse(json) as Record<string, unknown>;
  change(compact);
  return Buffer.from(JSON.stringify(compact), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function storeWith(invite: CrewInvitation): CrewStoreState {
  return { ...createEmptyCrewStore("Alex"), invitations: [invite] };
}

describe("invite trust", () => {
  it("accepts a link that matches the invite stored on this phone", () => {
    const invite = sampleInvite();
    const token = tokenFrom(invite);
    const store = storeWith(invite);
    const assessment = assessInviteToken(token, invite);
    expect(assessment.status).toBe("verified");
    if (assessment.status === "verified") {
      expect(assessment.invitation.proposedRoles).toEqual(["anchor"]);
      expect(assessment.invitation).toBe(invite);
    }
    const applied = applyInviteToken(store, token);
    expect(applied.store).toBe(store);
    expect(applied.store.invitations[0]?.proposedPermissions).toEqual(invite.proposedPermissions);
  });

  it("rejects a changed role, name, id, or permission list without changing stored crew", () => {
    const invite = sampleInvite(["observer"]);
    const store = storeWith(invite);
    const token = tokenFrom(invite);
    const cases = [
      rewriteToken(token, (compact) => {
        compact.r = ["captain"];
      }),
      rewriteToken(token, (compact) => {
        compact.pn = "Someone else";
      }),
      rewriteToken(token, (compact) => {
        compact.p = ["manageBilling", "manageRoles"];
      })
    ];
    for (const tampered of cases) {
      const applied = applyInviteToken(store, tampered);
      expect(applied.assessment.status).toBe("rejected");
      expect(applied.store).toBe(store);
      expect(store.invitations[0]).toBe(invite);
      expect(store.memberships).toHaveLength(0);
    }
    const changedId = rewriteToken(token, (compact) => {
      compact.i = "inv-other";
    });
    const idApplied = applyInviteToken(store, changedId);
    expect(idApplied.assessment.status).toBe("unverified");
    expect(idApplied.store).toBe(store);
    expect(store.invitations).toHaveLength(1);
    expect(store.invitations[0]?.id).toBe("inv-trust");
    const decoded = decodeSharedInvitePayload(
      rewriteToken(token, (compact) => {
        compact.p = ["viewNudges", "manageBilling"];
      })
    );
    expect(decoded?.invitation.proposedPermissions.manageBilling).toBe(false);
  });

  it("rejects missing or invalid integrity data when this phone has a stored secret", () => {
    const invite = sampleInvite();
    const store = storeWith(invite);
    const token = tokenFrom(invite);
    const missing = rewriteToken(token, (compact) => {
      delete compact.mac;
    });
    const invalid = rewriteToken(token, (compact) => {
      compact.mac = "ab".repeat(32);
    });
    const plantedSecret = rewriteToken(token, (compact) => {
      compact.integritySecret = invite.integritySecret;
      delete compact.mac;
    });
    for (const bad of [missing, invalid, plantedSecret]) {
      const applied = applyInviteToken(store, bad);
      expect(applied.assessment.status).toBe("rejected");
      if (applied.assessment.status === "rejected") {
        expect(applied.assessment.reason).toBe("integrity");
      }
      expect(applied.store).toBe(store);
    }
  });

  it("rejects malformed payloads and unsupported roles without partial persistence", () => {
    const store = storeWith(sampleInvite());
    const malformed = applyInviteToken(store, "%%%");
    expect(malformed.assessment).toEqual({ status: "rejected", reason: "malformed" });
    expect(malformed.store).toBe(store);

    const unsupported = applyInviteToken(
      store,
      rewriteToken(tokenFrom(sampleInvite()), (compact) => {
        compact.r = ["wizard"];
        delete compact.mac;
      })
    );
    expect(unsupported.assessment).toEqual({ status: "rejected", reason: "unsupported" });
    expect(unsupported.store).toBe(store);
    expect(store.profiles.some((profile) => profile.id === "profile-1")).toBe(false);
  });

  it("builds invite and recovery links for both app identities", () => {
    expect(buildAppInviteLink("inv-1", "abc", "nudge-me")).toBe("nudge-me://invite/inv-1?d=abc");
    expect(buildAppInviteLink("inv-1", "abc", "nudge-me-v3")).toBe("nudge-me-v3://invite/inv-1?d=abc");
    expect(recoveryWebLink("tok")).toBe("https://nudgemeready.app/recover?t=tok");
    expect(recoveryAppLink("tok", "nudge-me")).toBe("nudge-me://recover?t=tok");
    expect(recoveryAppLink("tok", "nudge-me-v3")).toBe("nudge-me-v3://recover?t=tok");
    expect(parseRecoverToken("nudge-me-v3://recover?t=tok")).toBe("tok");
    expect(parseRecoverToken("https://nudgemeready.app/recover?t=tok")).toBe("tok");
    expect(parseRecoverToken("nudge-me://invite/inv-1?d=abc")).toBeNull();
  });
});
