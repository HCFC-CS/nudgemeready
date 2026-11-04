import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/ciphers/utils.js";

import type { CrewStoreState } from "../data/mockCrewData";
import { inviteAppLink, inviteWebLink, parseWebOrAppUrl } from "./appLinks";
import type {
  ConsentType,
  CrewInvitation,
  CrewPermissionKey,
  CrewPermissionSet,
  CrewRole,
  InviteMethod
} from "../types/crew";
import { mergeRolePermissions } from "../types/crew";

const CREW_ROLES: readonly CrewRole[] = [
  "captain",
  "guardian",
  "guide",
  "anchor",
  "cheerleader",
  "observer",
  "admin"
];

const PERMISSION_KEYS: readonly CrewPermissionKey[] = [
  "viewNudges",
  "createNudges",
  "editNudges",
  "completeNudges",
  "viewMedicationNudges",
  "viewFinancialNudges",
  "viewWellbeingCheckIns",
  "viewTravelNudges",
  "viewLocationNudges",
  "receiveMissedNudgeAlerts",
  "receiveEscalationAlerts",
  "inviteCrewMembers",
  "manageRoles",
  "manageBilling",
  "accessOrganisationDashboard",
  "exportReports",
  "viewAuditLog",
  "sendEncouragement",
  "viewProgress",
  "addProfessionalNotes"
];

const CONSENT_TYPES: readonly ConsentType[] = [
  "health",
  "medication",
  "finance",
  "location",
  "wellbeing",
  "appointments",
  "travel",
  "professional_notes"
];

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
  v: 2 | 3;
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
  mac?: string;
};

function randomInviteSecret() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function compactSigningBody(compact: CompactInvitePayload) {
  const { mac: _mac, ...rest } = compact;
  return JSON.stringify(rest);
}

function signCompactPayload(compact: CompactInvitePayload, secret: string) {
  const mac = hmac(sha256, utf8ToBytes(secret), utf8ToBytes(compactSigningBody(compact)));
  return bytesToHex(mac);
}

/**
 * Confirms a link matches a secret already stored on this phone.
 * The secret is never part of the link. A matching code does not prove
 * who sent the link to someone else's phone.
 */
export function verifyInviteMac(compact: CompactInvitePayload, secret: string) {
  if (!compact.mac || !secret) {
    return false;
  }
  const expected = signCompactPayload({ ...compact }, secret);
  if (expected.length !== compact.mac.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= expected.charCodeAt(i) ^ compact.mac.charCodeAt(i);
  }
  return mismatch === 0;
}

function truePermissionKeys(permissions: CrewPermissionSet): CrewPermissionKey[] {
  return (Object.keys(permissions) as CrewPermissionKey[]).filter((key) => permissions[key]);
}

function permissionsFromTrueKeys(keys: CrewPermissionKey[] | undefined, roles: CrewRole[]): CrewPermissionSet {
  const defaults = mergeRolePermissions(roles);
  if (!keys) {
    return defaults;
  }
  const next = { ...defaults };
  for (const key of Object.keys(next) as CrewPermissionKey[]) {
    next[key] = defaults[key] && keys.includes(key);
  }
  return next;
}

function toCompactInvitePayload(payload: SharedInvitePayload): CompactInvitePayload {
  const invite = payload.invitation;
  const compact: CompactInvitePayload = {
    v: 3,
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
  const compact = toCompactInvitePayload(payload);
  const secret = payload.invitation.integritySecret;
  if (secret) {
    compact.mac = signCompactPayload(compact, secret);
  }
  return toBase64Url(JSON.stringify(compact));
}

export function decodeSharedInvitePayload(raw: string): SharedInvitePayload | null {
  try {
    const parsed = JSON.parse(fromBase64Url(raw)) as SharedInvitePayload | CompactInvitePayload;
    if ((parsed?.v === 2 || parsed?.v === 3) && "i" in parsed && parsed.i && parsed.pid && parsed.cid && parsed.mid) {
      return fromCompactInvitePayload(parsed);
    }
    if (parsed?.v !== 1 || !("invitation" in parsed) || !parsed.invitation?.id || !parsed.crew?.id || !parsed.targetProfile?.id) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type UnverifiedInvitePreview = {
  id: string;
  invitedByName: string;
  targetProfileName: string;
  roles: CrewRole[];
  verified: false;
};

export type InviteLinkAssessment =
  | { status: "verified"; invitation: CrewInvitation }
  | { status: "unverified"; preview: UnverifiedInvitePreview }
  | { status: "rejected"; reason: "malformed" | "unsupported" | "integrity" };

function isNonEmptyString(value: unknown, max = 200): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function isSupportedRole(value: unknown): value is CrewRole {
  return typeof value === "string" && (CREW_ROLES as readonly string[]).includes(value);
}

function readCompactToken(
  raw: string
): CompactInvitePayload | { legacy: SharedInvitePayload } | { unsupported: true } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(raw));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (record.v === 1 && record.invitation && typeof record.invitation === "object") {
    const legacy = decodeSharedInvitePayload(raw);
    return legacy ? { legacy } : null;
  }
  if (record.v !== 2 && record.v !== 3) {
    return null;
  }
  if (
    !isNonEmptyString(record.i) ||
    !isNonEmptyString(record.by) ||
    !isNonEmptyString(record.pn) ||
    !isNonEmptyString(record.pid) ||
    !isNonEmptyString(record.cid) ||
    !isNonEmptyString(record.mid) ||
    !isNonEmptyString(record.x, 40)
  ) {
    return null;
  }
  if (!Array.isArray(record.r) || record.r.length === 0) {
    return null;
  }
  if (!record.r.every(isSupportedRole)) {
    return { unsupported: true };
  }
  if (record.p !== undefined) {
    if (!Array.isArray(record.p) || !record.p.every((key) => (PERMISSION_KEYS as readonly string[]).includes(String(key)))) {
      return null;
    }
  }
  if (record.c !== undefined) {
    if (!Array.isArray(record.c) || !record.c.every((key) => (CONSENT_TYPES as readonly string[]).includes(String(key)))) {
      return null;
    }
  }
  if (record.mac !== undefined && (typeof record.mac !== "string" || !/^[0-9a-f]{64}$/i.test(record.mac))) {
    return null;
  }
  return record as CompactInvitePayload;
}

function previewFromCompact(compact: CompactInvitePayload): UnverifiedInvitePreview | null {
  if (!Array.isArray(compact.r) || compact.r.length === 0 || !compact.r.every(isSupportedRole)) {
    return null;
  }
  return {
    id: compact.i,
    invitedByName: compact.by,
    targetProfileName: compact.pn,
    roles: compact.r,
    verified: false
  };
}

/**
 * A link can be trusted only when this phone already stored the invite and
 * the link's code matches that phone-only secret. There is no server that
 * can vouch for a link opened on someone else's phone.
 */
export function assessInviteToken(rawToken: string, existing?: CrewInvitation | null): InviteLinkAssessment {
  const compact = readCompactToken(rawToken);
  if (!compact) {
    return { status: "rejected", reason: "malformed" };
  }
  if ("unsupported" in compact) {
    return { status: "rejected", reason: "unsupported" };
  }
  if ("legacy" in compact) {
    const roles = compact.legacy.invitation.proposedRoles;
    if (!roles.length || !roles.every(isSupportedRole)) {
      return { status: "rejected", reason: "unsupported" };
    }
    return {
      status: "unverified",
      preview: {
        id: compact.legacy.invitation.id,
        invitedByName: compact.legacy.invitation.invitedByName,
        targetProfileName: compact.legacy.targetProfile.name,
        roles,
        verified: false
      }
    };
  }
  if (!compact.r.every(isSupportedRole)) {
    return { status: "rejected", reason: "unsupported" };
  }
  const localSecret = existing?.integritySecret;
  if (localSecret) {
    const macMatches = verifyInviteMac(compact, localSecret);
    const sameInvite =
      macMatches &&
      compact.i === existing.id &&
      compact.pid === existing.targetProfileId &&
      compact.cid === existing.targetCrewId &&
      compact.mid === existing.membershipId &&
      compact.by === existing.invitedByName &&
      compact.pn === existing.targetProfileName &&
      compact.r.join("|") === existing.proposedRoles.join("|");
    if (!sameInvite) {
      return { status: "rejected", reason: "integrity" };
    }
    return { status: "verified", invitation: existing };
  }
  const preview = previewFromCompact(compact);
  if (!preview) {
    return { status: "rejected", reason: "unsupported" };
  }
  return { status: "unverified", preview };
}

/** Unverified and rejected links do not change stored Crew records. */
export function applyAssessedInvite(store: CrewStoreState, assessment: InviteLinkAssessment): CrewStoreState {
  if (assessment.status !== "verified") {
    return store;
  }
  const alreadyStored = store.invitations.some((entry) => entry.id === assessment.invitation.id);
  if (!alreadyStored) {
    return store;
  }
  return store;
}

export function applyInviteToken(store: CrewStoreState, rawToken: string): {
  store: CrewStoreState;
  assessment: InviteLinkAssessment;
} {
  let parsedId: string | undefined;
  const compact = readCompactToken(rawToken);
  if (compact && "legacy" in compact) {
    parsedId = compact.legacy.invitation.id;
  } else if (compact && !("legacy" in compact) && !("unsupported" in compact)) {
    parsedId = compact.i;
  }
  const existing = parsedId ? store.invitations.find((entry) => entry.id === parsedId) : undefined;
  const assessment = assessInviteToken(rawToken, existing ?? null);
  return { store: applyAssessedInvite(store, assessment), assessment };
}

export function buildInviteLink(inviteId: string, payloadToken?: string) {
  return inviteWebLink(inviteId, payloadToken);
}

export function buildAppInviteLink(inviteId: string, payloadToken?: string, scheme?: string | null) {
  return inviteAppLink(inviteId, payloadToken, scheme);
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
    updatedAt: now.toISOString(),
    integritySecret: randomInviteSecret()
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

export function parseInviteFromUrl(url: string): { inviteId?: string; payload: SharedInvitePayload | null } {
  const parsed = parseWebOrAppUrl(url);
  if (!parsed) {
    return { inviteId: undefined, payload: null };
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  const inviteIndex = parts.findIndex((part) => part === "invite");
  const inviteId = inviteIndex >= 0 ? parts[inviteIndex + 1] : undefined;
  const token = parsed.searchParams.get("d") ?? undefined;
  return {
    inviteId: inviteId || undefined,
    payload: token ? decodeSharedInvitePayload(token) : null
  };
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
    updatedAt: now.toISOString(),
    integritySecret: invite.integritySecret ?? randomInviteSecret()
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
