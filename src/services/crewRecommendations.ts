import { contactFavoriteKey } from "./favoriteContactsStorage";
import {
  crewRoleCopy,
  defaultCrewPermissions,
  mergeRolePermissions,
  PERMISSION_LABELS,
  SENSITIVE_PERMISSIONS,
  type CrewPermissionKey,
  type CrewPermissionSet,
  type CrewRole,
  type InviteMethod,
  type InviteStatus
} from "../types/crew";

/** A contact the person starred inside Nudge me Ready. Phone-app stars are not used. */
export type AppFavoriteContact = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  appFavorite?: boolean;
  deviceFavorite?: boolean;
};

export type CrewRosterPerson = {
  name: string;
  email?: string;
  phone?: string;
  status: InviteStatus;
};

export type CrewRecommendation = {
  key: string;
  name: string;
  email?: string;
  phone?: string;
  /** How the invite can be addressed from the details we already have. */
  detail: "email" | "phone" | "missing";
  pending: boolean;
  pendingLabel?: string;
};

export type RecommendationPrefill = {
  memberName: string;
  contact: string;
  method: InviteMethod;
  missingDetail: boolean;
  pending: boolean;
  /** Selecting a person never creates a crew membership. */
  createsMembership: false;
  /** Access waits until they accept the existing invite. */
  grantsAccess: false;
};

const PENDING_STATUSES = new Set<InviteStatus>(["sent", "draft", "expired"]);

function phoneKey(phone?: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 7) {
    return "";
  }
  return digits.slice(-10);
}

function emailKey(email?: string) {
  return (email ?? "").trim().toLowerCase();
}

function nameKey(name: string) {
  return name.trim().toLowerCase();
}

export function isAppFavorite(contact: AppFavoriteContact, favoriteKeys: readonly string[]) {
  if (contact.appFavorite) {
    return true;
  }
  const keys = new Set(favoriteKeys.map((key) => key.trim()).filter(Boolean));
  return keys.has(contactFavoriteKey(contact)) || (contact.id ? keys.has(contact.id) : false);
}

/** In-app stars only. A phone-starred contact stays out unless it was starred here. */
export function appFavoriteContacts(contacts: AppFavoriteContact[], favoriteKeys: readonly string[]) {
  return contacts.filter((contact) => isAppFavorite(contact, favoriteKeys));
}

export function sameCrewPerson(
  left: { name: string; email?: string; phone?: string },
  right: { name: string; email?: string; phone?: string }
) {
  const leftEmail = emailKey(left.email);
  const rightEmail = emailKey(right.email);
  if (leftEmail && rightEmail && leftEmail === rightEmail) {
    return true;
  }
  const leftPhone = phoneKey(left.phone);
  const rightPhone = phoneKey(right.phone);
  if (leftPhone && rightPhone && leftPhone === rightPhone) {
    return true;
  }
  if (!nameKey(left.name) || nameKey(left.name) !== nameKey(right.name)) {
    return false;
  }
  if (leftEmail && rightEmail && leftEmail !== rightEmail) {
    return false;
  }
  if (leftPhone && rightPhone && leftPhone !== rightPhone) {
    return false;
  }
  return true;
}

function pendingLabel(status: InviteStatus) {
  if (status === "expired") {
    return "Earlier invite expired";
  }
  if (status === "draft") {
    return "Invite not sent yet";
  }
  return "Invite already sent";
}

/**
 * People starred in this app, for the Crew invite screen.
 * Accepted members are left out. Pending invites stay visible and labelled.
 * Unresolved star keys are skipped — a name is never invented.
 */
export function buildCrewRecommendations(
  contacts: AppFavoriteContact[],
  favoriteKeys: readonly string[],
  members: CrewRosterPerson[]
): CrewRecommendation[] {
  const favorites = appFavoriteContacts(contacts, favoriteKeys);
  const recommendations: CrewRecommendation[] = [];

  for (const contact of favorites) {
    const matches = members.filter((member) => sameCrewPerson(contact, member));
    if (matches.some((member) => member.status === "accepted")) {
      continue;
    }
    const pending = matches.find((member) => PENDING_STATUSES.has(member.status));
    const email = contact.email?.trim() || undefined;
    const phone = contact.phone?.trim() || undefined;
    recommendations.push({
      key: contactFavoriteKey(contact),
      name: contact.name.trim(),
      email,
      phone,
      detail: email ? "email" : phone ? "phone" : "missing",
      pending: Boolean(pending),
      pendingLabel: pending ? pendingLabel(pending.status) : undefined
    });
  }

  return recommendations.sort((left, right) => left.name.localeCompare(right.name));
}

/** Fills the invite form. Does not create a membership or turn permissions on. */
export function prefillCrewRecommendation(person: CrewRecommendation): RecommendationPrefill {
  const method: InviteMethod = person.email ? "email" : person.phone ? "sms" : "link";
  return {
    memberName: person.name,
    contact: person.email || person.phone || "",
    method,
    missingDetail: person.detail === "missing",
    pending: person.pending,
    createsMembership: false,
    grantsAccess: false
  };
}

function listPhrase(items: string[]) {
  if (items.length <= 1) {
    return items[0] ?? "";
  }
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Plain language for the permissions those roles actually turn on. */
export function explainChosenRoles(roles: CrewRole[], permissions?: CrewPermissionSet) {
  const unique = roles.filter((role, index) => roles.indexOf(role) === index);
  if (!unique.length) {
    return "Choose a Crew role to see what they can do.";
  }
  const merged = permissions ?? mergeRolePermissions(unique);
  const can = (Object.keys(PERMISSION_LABELS) as CrewPermissionKey[])
    .filter((key) => merged[key])
    .map((key) => {
      const label = PERMISSION_LABELS[key];
      return label.charAt(0).toLowerCase() + label.slice(1);
    });
  const titles = unique.map((role) => crewRoleCopy[role].title);
  const title = titles.length === 1 ? titles[0] : titles.join(" and ");
  const lead = unique.length === 1 ? crewRoleCopy[unique[0]].uiCopy : "Together, these roles combine.";
  const canLine = can.length
    ? `${title} can ${listPhrase(can)}.`
    : `${title} has no extra permissions turned on.`;
  const sensitive = SENSITIVE_PERMISSIONS.some((key) => merged[key]);
  const sensitiveLine = sensitive
    ? " Sensitive access stays off until you give consent and they accept."
    : " They only get this access after they accept.";
  return `${lead} ${canLine}${sensitiveLine}`;
}

export function enabledPermissionLabels(roles: CrewRole[]) {
  const merged = mergeRolePermissions(roles);
  return (Object.keys(PERMISSION_LABELS) as CrewPermissionKey[])
    .filter((key) => merged[key])
    .map((key) => PERMISSION_LABELS[key]);
}

export type InviteReview = {
  canSend: boolean;
  reason?: string;
  explanation: string;
};

function draftPerson(memberName: string, contact: string, method: InviteMethod) {
  if (method === "email") {
    return { name: memberName, email: contact };
  }
  if (method === "sms" || method === "whatsapp") {
    return { name: memberName, phone: contact };
  }
  return { name: memberName };
}

/** Review gate. Sending is refused for people who are already in, or already invited. */
export function reviewCrewInvite(input: {
  memberName: string;
  contact: string;
  method: InviteMethod;
  roles: CrewRole[];
  members: CrewRosterPerson[];
  permissions?: CrewPermissionSet;
}): InviteReview {
  const explanation = explainChosenRoles(input.roles, input.permissions);
  if (!input.roles.length) {
    return { canSend: false, reason: "Choose a Crew role first.", explanation };
  }
  if (input.method !== "link" && !input.contact.trim()) {
    return {
      canSend: false,
      reason: "Add an email or mobile number, or choose a shareable link.",
      explanation
    };
  }
  const person = draftPerson(input.memberName, input.contact, input.method);
  const matches = input.members.filter((member) => sameCrewPerson(person, member));
  if (matches.some((member) => member.status === "accepted")) {
    return { canSend: false, reason: "They're already in this Crew.", explanation };
  }
  if (matches.some((member) => PENDING_STATUSES.has(member.status))) {
    return {
      canSend: false,
      reason: "An invite is already waiting. You can resend it from Crew.",
      explanation
    };
  }
  return { canSend: true, explanation };
}

/** Used by tests to prove a role explanation follows the permission map, not a separate list. */
export function roleHasPermission(role: CrewRole, key: CrewPermissionKey) {
  return defaultCrewPermissions[role][key];
}
