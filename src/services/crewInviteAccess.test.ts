import { describe, expect, it } from "vitest";

import { actorMayManageMembership, rolesArePermitted } from "./crewAccess";
import {
  applySharedInviteToStore,
  buildInviteDraft,
  decodeSharedInvitePayload,
  decideInviteAccess,
  encodeSharedInvitePayload,
  type SharedInvitePayload
} from "./crewInvites";

function storedInvite() {
  return buildInviteDraft({
    inviteId: "inv1",
    invitedByName: "Mum",
    targetProfileName: "Alex",
    method: "link",
    roles: ["anchor"],
    invitedByUserId: "user-me",
    targetCrewId: "crew1",
    targetProfileId: "profile1",
    membershipId: "mem1"
  });
}

function payloadFor(invite = storedInvite()): SharedInvitePayload {
  const token = new URL(invite.inviteLink).searchParams.get("d");
  const payload = decodeSharedInvitePayload(token ?? "");
  if (!payload) {
    throw new Error("fixture invite did not decode");
  }
  return payload;
}

describe("crew invite access", () => {
  it("allows a link only when it matches an invitation already stored on this phone", () => {
    const stored = storedInvite();
    const decision = decideInviteAccess(stored, payloadFor(stored));
    expect(decision.grant).toBe(true);
    expect(decision.kind).toBe("matched");
  });

  it("rejects a damaged link and an unknown role without granting access", () => {
    expect(decideInviteAccess(undefined, null).grant).toBe(false);
    expect(decideInviteAccess(undefined, decodeSharedInvitePayload("not-an-invite")).grant).toBe(false);
    const broken = payloadFor();
    broken.invitation = { ...broken.invitation, proposedRoles: ["wizard" as never] };
    const decision = decideInviteAccess(undefined, broken);
    expect(decision.grant).toBe(false);
    expect(decision.kind).toBe("invalid");
    expect(rolesArePermitted(["wizard"])).toBe(false);
    const tampered = payloadFor();
    tampered.invitation = { ...tampered.invitation, proposedRoles: ["wizard" as never] };
    expect(decodeSharedInvitePayload(encodeSharedInvitePayload(tampered))).toBeNull();
  });

  it("rejects a changed role, permission, or id and leaves stored crew untouched", () => {
    const stored = storedInvite();
    const state = {
      profiles: [{ id: "profile-self" }],
      crews: [],
      invitations: [stored],
      memberships: []
    };

    const changedRole = payloadFor(stored);
    changedRole.invitation = { ...changedRole.invitation, proposedRoles: ["captain"] };
    const roleDecision = decideInviteAccess(stored, changedRole);
    expect(roleDecision.grant).toBe(false);
    expect(roleDecision.kind).toBe("altered");
    expect(applySharedInviteToStore(state, changedRole)).toBe(state);

    const changedPermission = payloadFor(stored);
    changedPermission.invitation = {
      ...changedPermission.invitation,
      proposedPermissions: { ...changedPermission.invitation.proposedPermissions, manageRoles: true }
    };
    expect(decideInviteAccess(stored, changedPermission).kind).toBe("altered");

    const changedId = payloadFor(stored);
    changedId.invitation = { ...changedId.invitation, id: "someone-else" };
    expect(decideInviteAccess(stored, changedId).kind).toBe("altered");
    expect(state.memberships).toEqual([]);
    expect(state.invitations).toEqual([stored]);
  });

  it("describes an unverified link and does not create membership", () => {
    const payload = payloadFor();
    const decision = decideInviteAccess(undefined, payload);
    expect(decision.grant).toBe(false);
    expect(decision.kind).toBe("unverified");
    expect(decision.message).toContain("won't add you");
    const state = { profiles: [], crews: [], invitations: [], memberships: [] };
    expect(applySharedInviteToStore(state, payload)).toBe(state);
    expect(state.memberships).toEqual([]);
  });
});

describe("crew role changes", () => {
  const profiles = [{ id: "profile1", isSelf: false, userId: "someone-else" }];
  const crews = [{ id: "crew1", supportedProfileId: "profile1" }];

  it("lets the person or an accepted captain change roles, and rejects anyone else", () => {
    const memberships = [
      {
        id: "mem1",
        crewId: "crew1",
        userId: "captain-user",
        inviteStatus: "accepted",
        isPrimaryCaptain: true,
        roles: ["captain"]
      }
    ];
    expect(
      actorMayManageMembership({
        profiles: [{ id: "profile1", isSelf: true, userId: "me" }],
        crews,
        memberships,
        membershipId: "mem1",
        actorUserId: "me"
      })
    ).toBe(true);
    expect(
      actorMayManageMembership({
        profiles,
        crews,
        memberships,
        membershipId: "mem1",
        actorUserId: "captain-user"
      })
    ).toBe(true);
    expect(
      actorMayManageMembership({
        profiles,
        crews,
        memberships,
        membershipId: "mem1",
        actorUserId: "visitor"
      })
    ).toBe(false);
  });
});
