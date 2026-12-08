import type { CrewRole } from "../types/crew";

export const KNOWN_CREW_ROLES: readonly CrewRole[] = [
  "captain",
  "guardian",
  "guide",
  "anchor",
  "cheerleader",
  "observer",
  "admin"
];

export function isKnownCrewRole(role: string): role is CrewRole {
  return (KNOWN_CREW_ROLES as readonly string[]).includes(role);
}

export function rolesArePermitted(roles: readonly string[]): roles is CrewRole[] {
  return roles.length > 0 && roles.every((role) => isKnownCrewRole(role));
}

type ManageProfile = { id: string; isSelf?: boolean; userId?: string };
type ManageCrew = { id: string; supportedProfileId: string };
type ManageMembership = {
  id: string;
  crewId: string;
  userId?: string;
  inviteStatus: string;
  isPrimaryCaptain?: boolean;
  roles: readonly string[];
};

/** Same rule as inviting: the person themselves, or an accepted captain of that crew. */
export function actorMayManageMembership(input: {
  profiles: readonly ManageProfile[];
  crews: readonly ManageCrew[];
  memberships: readonly ManageMembership[];
  membershipId: string;
  actorUserId: string;
}) {
  const membership = input.memberships.find((entry) => entry.id === input.membershipId);
  if (!membership) {
    return false;
  }
  const crew = input.crews.find((entry) => entry.id === membership.crewId);
  if (!crew) {
    return false;
  }
  const profile = input.profiles.find((entry) => entry.id === crew.supportedProfileId);
  if (!profile) {
    return false;
  }
  if (profile.isSelf || profile.userId === input.actorUserId) {
    return true;
  }
  return input.memberships.some(
    (entry) =>
      entry.crewId === crew.id &&
      entry.userId === input.actorUserId &&
      entry.inviteStatus === "accepted" &&
      (entry.isPrimaryCaptain || entry.roles.includes("captain"))
  );
}
