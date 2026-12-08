import { currentAppScheme, normalizeAppUrl } from "./appLinks";
import { isKnownCrewRole } from "./crewAccess";
import type {
  ConsentType,
  CrewInvitation,
  CrewPermissionKey,
  CrewPermissionSet,
  CrewRole,
  InviteMethod
} from "../types/crew";
import { mergeRolePermissions } from "../types/crew";

const INVITE_BASE = "https://nudgemeready.app/invite";

export type SharedInvitePayload = {
  v: 1;
  invitation: CrewInvitation;
  targetProfile: {
    id: string;
    name: string;
    avatarSymbol?: string;
  };
  crew: {
    id: string;
    name: string;
    supportedProfileId: string;
  };
};

function toBase64Url(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const base64 =
    typeof globalThis.btoa === "function" ? globalThis.btoa(binary) : manualBase64Encode(binary);
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function manualBase64Encode(binary: string) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  for (let i = 0; i < binary.length; i += 3) {
    const a = binary.charCodeAt(i);
    const b = binary.charCodeAt(i + 1);
    const c = binary.charCodeAt(i + 2);
    const triplet = (a << 16) | ((Number.isNaN(b) ? 0 : b) << 8) | (Number.isNaN(c) ? 0 : c);
    output += chars[(triplet >> 18) & 63];
    output += chars[(triplet >> 12) & 63];
    output += Number.isNaN(b) ? "=" : chars[(triplet >> 6) & 63];
    output += Number.isNaN(c) ? "=" : chars[triplet & 63];
  }
  return output;
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const withPad = padded + "=".repeat((4 - (padded.length % 4)) % 4);
  const binary =
    typeof globalThis.atob === "function"
      ? globalThis.atob(withPad)
      : manualBase64Decode(withPad);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function manualBase64Decode(value: string) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const cleaned = value.replace(/=+$/g, "");
  let output = "";
  for (let i = 0; i < cleaned.length; i += 4) {
    const a = chars.indexOf(cleaned[i] ?? "A");
    const b = chars.indexOf(cleaned[i + 1] ?? "A");
    const c = chars.indexOf(cleaned[i + 2] ?? "A");
    const d = chars.indexOf(cleaned[i + 3] ?? "A");
    const triplet = (a << 18) | (b << 12) | ((c & 63) << 6) | (d & 63);
    output += String.fromCharCode((triplet >> 16) & 255);
    if (cleaned[i + 2] && cleaned[i + 2] !== "=") output += String.fromCharCode((triplet >> 8) & 255);
    if (cleaned[i + 3] && cleaned[i + 3] !== "=") output += String.fromCharCode(triplet & 255);
  }
  return output;
}

type CompactInvitePayload = {
  v: 2;
  i: string;
  by: string;
  pn: string;
  pid: string;
  cid: string;
  mid: string;
  r: CrewRole[];
  p?: CrewPermissionKey[];
  c?: ConsentType[];
  x: string;
  a?: string;
  cn?: string;
};

function truePermissionKeys(permissions: CrewPermissionSet): CrewPermissionKey[] {
  return (Object.keys(permissions) as CrewPermissionKey[]).filter((key) => permissions[key]);
}

function permissionsFromTrueKeys(keys: CrewPermissionKey[] | undefined, roles: CrewRole[]): CrewPermissionSet {
  const next = mergeRolePermissions(roles);
  if (!keys) {
    return next;
  }
  for (const key of Object.keys(next) as CrewPermissionKey[]) {
    next[key] = keys.includes(key);
  }
  return next;
}

function toCompactInvitePayload(payload: SharedInvitePayload): CompactInvitePayload {
  const invite = payload.invitation;
  const compact: CompactInvitePayload = {
    v: 2,
    i: invite.id,
    by: invite.invitedByName,
    pn: payload.targetProfile.name,
    pid: payload.targetProfile.id,
    cid: payload.crew.id,
    mid: invite.membershipId,
    r: invite.proposedRoles,
    x: invite.expiresAt
  };
  const permissionKeys = truePermissionKeys(invite.proposedPermissions);
  if (permissionKeys.length) {
    compact.p = permissionKeys;
  }
  if (invite.proposedConsents.length) {
    compact.c = invite.proposedConsents;
  }
  if (payload.targetProfile.avatarSymbol) {
    compact.a = payload.targetProfile.avatarSymbol;
  }
  const defaultCrewName = `${payload.targetProfile.name}'s Crew`;
  if (payload.crew.name && payload.crew.name !== defaultCrewName) {
    compact.cn = payload.crew.name;
  }
  return compact;
}

function fromCompactInvitePayload(compact: CompactInvitePayload): SharedInvitePayload {
  const now = new Date().toISOString();
  const invitation: CrewInvitation = {
    id: compact.i,
    invitedByUserId: "shared",
    invitedByName: compact.by,
    inviteMethod: "link",
    inviteLink: buildInviteLink(compact.i),
    targetCrewId: compact.cid,
    targetProfileId: compact.pid,
    targetProfileName: compact.pn,
    membershipId: compact.mid,
    proposedRoles: compact.r,
    proposedPermissions: permissionsFromTrueKeys(compact.p, compact.r),
    proposedConsents: compact.c ?? [],
    status: "sent",
    expiresAt: compact.x,
    createdAt: now,
    updatedAt: now
  };
  return {
    v: 1,
    invitation,
    targetProfile: {
      id: compact.pid,
      name: compact.pn,
      avatarSymbol: compact.a
    },
    crew: {
      id: compact.cid,
      name: compact.cn ?? `${compact.pn}'s Crew`,
      supportedProfileId: compact.pid
    }
  };
}

export function encodeSharedInvitePayload(payload: SharedInvitePayload) {
  return toBase64Url(JSON.stringify(toCompactInvitePayload(payload)));
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function permissionKeysAreKnown(keys: unknown): keys is CrewPermissionKey[] {
  if (!Array.isArray(keys)) {
    return false;
  }
  const known = new Set(Object.keys(mergeRolePermissions(["observer"])));
  return keys.every((key) => typeof key === "string" && known.has(key));
}

function rolesAreKnown(roles: unknown): roles is CrewRole[] {
  return Array.isArray(roles) && roles.length > 0 && roles.every((role) => typeof role === "string" && isKnownCrewRole(role));
}

function compactIsUsable(compact: CompactInvitePayload) {
  return (
    compact.v === 2 &&
    nonEmpty(compact.i) &&
    nonEmpty(compact.by) &&
    nonEmpty(compact.pn) &&
    nonEmpty(compact.pid) &&
    nonEmpty(compact.cid) &&
    nonEmpty(compact.mid) &&
    nonEmpty(compact.x) &&
    rolesAreKnown(compact.r) &&
    (compact.p == null || permissionKeysAreKnown(compact.p))
  );
}

function sharedPayloadIsUsable(payload: SharedInvitePayload) {
  return (
    payload.v === 1 &&
    nonEmpty(payload.invitation?.id) &&
    nonEmpty(payload.crew?.id) &&
    nonEmpty(payload.targetProfile?.id) &&
    payload.invitation.targetProfileId === payload.targetProfile.id &&
    payload.invitation.targetCrewId === payload.crew.id &&
    payload.crew.supportedProfileId === payload.targetProfile.id &&
    rolesAreKnown(payload.invitation.proposedRoles) &&
    Boolean(payload.invitation.proposedPermissions) &&
    permissionKeysAreKnown(Object.keys(payload.invitation.proposedPermissions))
  );
}

export function decodeSharedInvitePayload(raw: string): SharedInvitePayload | null {
  try {
    const parsed = JSON.parse(fromBase64Url(raw)) as SharedInvitePayload | CompactInvitePayload;
    if (parsed?.v === 2 && "i" in parsed) {
      if (!compactIsUsable(parsed)) {
        return null;
      }
      return fromCompactInvitePayload(parsed);
    }
    if (!parsed || parsed.v !== 1 || !("invitation" in parsed) || !sharedPayloadIsUsable(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function buildInviteLink(inviteId: string, payloadToken?: string) {
  if (payloadToken) {
    return `${INVITE_BASE}/${inviteId}?d=${payloadToken}`;
  }
  return `${INVITE_BASE}/${inviteId}`;
}

export function buildAppInviteLink(inviteId: string, payloadToken?: string) {
  const base = `${currentAppScheme()}://invite`;
  if (payloadToken) {
    return `${base}/${inviteId}?d=${payloadToken}`;
  }
  return `${base}/${inviteId}`;
}

export function buildSharedInvitePayload(input: {
  invitation: CrewInvitation;
  targetProfileName: string;
  targetProfileId: string;
  targetCrewId: string;
  targetCrewName: string;
  avatarSymbol?: string;
}): SharedInvitePayload {
  const tokenPayload: SharedInvitePayload = {
    v: 1,
    invitation: input.invitation,
    targetProfile: {
      id: input.targetProfileId,
      name: input.targetProfileName,
      avatarSymbol: input.avatarSymbol
    },
    crew: {
      id: input.targetCrewId,
      name: input.targetCrewName,
      supportedProfileId: input.targetProfileId
    }
  };
  return tokenPayload;
}

export function attachInvitePayloadToInvitation(
  invitation: CrewInvitation,
  payload: SharedInvitePayload
): CrewInvitation {
  const token = encodeSharedInvitePayload(payload);
  return {
    ...invitation,
    inviteLink: buildInviteLink(invitation.id, token)
  };
}

export function buildInviteDraft(input: {
  inviteId: string;
  invitedByName: string;
  targetProfileName: string;
  method: InviteMethod;
  roles: CrewRole[];
  permissions?: CrewPermissionSet;
  consents?: ConsentType[];
  email?: string;
  phone?: string;
  personalMessage?: string;
  invitedByUserId: string;
  targetCrewId: string;
  targetProfileId: string;
  membershipId: string;
  inviteeUserId?: string;
  targetCrewName?: string;
  avatarSymbol?: string;
}): CrewInvitation {
  const now = new Date();
  const expires = new Date(now);
  expires.setDate(expires.getDate() + 14);

  const draft: CrewInvitation = {
    id: input.inviteId,
    invitedByUserId: input.invitedByUserId,
    invitedByName: input.invitedByName,
    inviteMethod: input.method,
    email: input.email,
    phone: input.phone,
    inviteLink: buildInviteLink(input.inviteId),
    targetCrewId: input.targetCrewId,
    targetProfileId: input.targetProfileId,
    targetProfileName: input.targetProfileName,
    membershipId: input.membershipId,
    inviteeUserId: input.inviteeUserId,
    proposedRoles: input.roles,
    proposedPermissions: input.permissions ?? mergeRolePermissions(input.roles),
    proposedConsents: input.consents ?? [],
    status: "sent",
    personalMessage: input.personalMessage,
    expiresAt: expires.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };

  const payload = buildSharedInvitePayload({
    invitation: draft,
    targetProfileName: input.targetProfileName,
    targetProfileId: input.targetProfileId,
    targetCrewId: input.targetCrewId,
    targetCrewName: input.targetCrewName ?? `${input.targetProfileName}'s Crew`,
    avatarSymbol: input.avatarSymbol
  });

  return attachInvitePayloadToInvitation(draft, { ...payload, invitation: draft });
}

export function parseInviteFromUrl(url: string): {
  inviteId?: string;
  payload: SharedInvitePayload | null;
  payloadToken?: string;
} {
  try {
    const parsed = new URL(normalizeAppUrl(url));
    const parts = parsed.pathname.split("/").filter(Boolean);
    const inviteIndex = parts.findIndex((part) => part.toLowerCase() === "invite");
    if (inviteIndex < 0 && parsed.hostname.toLowerCase() !== "invite") {
      return { inviteId: undefined, payload: null };
    }
    const inviteId = inviteIndex >= 0 ? parts[inviteIndex + 1] : parts[0];
    const token = parsed.searchParams.get("d") ?? undefined;
    return {
      inviteId: inviteId || undefined,
      payload: token ? decodeSharedInvitePayload(token) : null,
      payloadToken: token
    };
  } catch {
    return { inviteId: undefined, payload: null };
  }
}

function sameRoles(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((role, index) => role === right[index]);
}

function samePermissions(left: CrewPermissionSet, right: CrewPermissionSet) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (Boolean(left[key as CrewPermissionKey]) !== Boolean(right[key as CrewPermissionKey])) {
      return false;
    }
  }
  return true;
}

export function invitationMatchesPayload(stored: CrewInvitation, payload: SharedInvitePayload) {
  const invite = payload.invitation;
  return (
    stored.id === invite.id &&
    stored.membershipId === invite.membershipId &&
    stored.targetProfileId === invite.targetProfileId &&
    stored.targetCrewId === invite.targetCrewId &&
    stored.targetProfileId === payload.targetProfile.id &&
    stored.targetCrewId === payload.crew.id &&
    payload.crew.supportedProfileId === payload.targetProfile.id &&
    sameRoles(stored.proposedRoles, invite.proposedRoles) &&
    samePermissions(stored.proposedPermissions, invite.proposedPermissions)
  );
}

export type InvitePreview = {
  invitedByName: string;
  targetProfileName: string;
  roles: CrewRole[];
};

export type InviteAccessDecision = {
  grant: boolean;
  kind: "matched" | "invalid" | "unverified" | "altered";
  message: string;
  preview?: InvitePreview;
};

/**
 * A link can name a sender, but this phone cannot prove that person sent it.
 * Access is allowed only when the link matches an invitation already stored here.
 */
export function decideInviteAccess(
  stored: CrewInvitation | undefined,
  payload: SharedInvitePayload | null
): InviteAccessDecision {
  if (!payload || !rolesAreKnown(payload.invitation?.proposedRoles)) {
    return {
      grant: false,
      kind: "invalid",
      message: "This invite link looks damaged. Ask for a fresh invite."
    };
  }
  const preview: InvitePreview = {
    invitedByName: payload.invitation.invitedByName?.trim() || "Someone",
    targetProfileName: payload.targetProfile?.name?.trim() || "someone",
    roles: payload.invitation.proposedRoles
  };
  if (!stored) {
    return {
      grant: false,
      kind: "unverified",
      message:
        "This phone can't confirm who sent this invite, so it won't add you to a Crew or change anyone's access.",
      preview
    };
  }
  if (!invitationMatchesPayload(stored, payload)) {
    return {
      grant: false,
      kind: "altered",
      message: "This link doesn't match the invite stored on this phone. Nothing was changed.",
      preview
    };
  }
  return {
    grant: true,
    kind: "matched",
    message: "This invite matches the one saved on this phone.",
    preview
  };
}

/** Unverified links are not written. Existing Crew records stay as they are. */
export function applySharedInviteToStore<T>(state: T, _payload: SharedInvitePayload): T {
  return state;
}

function inviteFromName(invite: CrewInvitation) {
  return invite.invitedByName.trim() || "Someone";
}

export function getEmailInviteCopy(invite: CrewInvitation) {
  return {
    subject: `${inviteFromName(invite)} invited you to a Crew`,
    body: `${inviteFromName(invite)} invited you to join a Crew on Nudge me Ready.

${invite.inviteLink}`
  };
}

export function getSmsInviteCopy(invite: CrewInvitation) {
  return `${inviteFromName(invite)} invited you to a Crew on Nudge me Ready:
${invite.inviteLink}`;
}

export function getWhatsAppInviteCopy(invite: CrewInvitation) {
  return getSmsInviteCopy(invite);
}

export function getInviteMethodLabel(method: InviteMethod) {
  if (method === "email") return "Email";
  if (method === "sms") return "SMS";
  if (method === "whatsapp") return "WhatsApp";
  return "Copy link";
}

export function extendInviteExpiry(invite: CrewInvitation, days = 14): CrewInvitation {
  const now = new Date();
  const expires = new Date(now);
  expires.setDate(expires.getDate() + days);
  const refreshed: CrewInvitation = {
    ...invite,
    status: "sent",
    expiresAt: expires.toISOString(),
    updatedAt: now.toISOString()
  };
  const payload = buildSharedInvitePayload({
    invitation: refreshed,
    targetProfileName: invite.targetProfileName,
    targetProfileId: invite.targetProfileId,
    targetCrewId: invite.targetCrewId,
    targetCrewName: `${invite.targetProfileName}'s Crew`
  });
  return attachInvitePayloadToInvitation(refreshed, { ...payload, invitation: refreshed });
}

export type InviteShareChannel = "email" | "sms" | "whatsapp" | "copy";

export function getInviteSharePayload(invite: CrewInvitation, channel: InviteShareChannel) {
  if (channel === "copy") {
    return { kind: "share" as const, message: getSmsInviteCopy(invite) };
  }
  if (channel === "email") {
    const copy = getEmailInviteCopy(invite);
    const to = invite.email ? encodeURIComponent(invite.email) : "";
    return {
      kind: "url" as const,
      url: `mailto:${to}?subject=${encodeURIComponent(copy.subject)}&body=${encodeURIComponent(copy.body)}`
    };
  }
  if (channel === "sms") {
    const to = invite.phone ? encodeURIComponent(invite.phone) : "";
    return {
      kind: "url" as const,
      url: `sms:${to}?body=${encodeURIComponent(getSmsInviteCopy(invite))}`
    };
  }
  return {
    kind: "url" as const,
    url: `https://wa.me/?text=${encodeURIComponent(getWhatsAppInviteCopy(invite))}`
  };
}
