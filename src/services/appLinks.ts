import Constants from "expo-constants";

/** Apple team id already published in the site association file and hosting notes. */
export const APPLE_TEAM_ID = "656UL52XWW";

export const WEB_ORIGIN = "https://nudgemeready.app";

export const APP_IDENTITIES = [
  {
    variant: "v2",
    scheme: "nudge-me",
    bundleIdentifier: "com.helencunliffe.nudgeme",
    version: "0.2.0"
  },
  {
    variant: "v3",
    scheme: "nudge-me-v3",
    bundleIdentifier: "com.helencunliffe.nudgeme.v3",
    version: "0.3.0"
  }
] as const;

export const ASSOCIATED_DOMAINS = ["applinks:nudgemeready.app", "applinks:www.nudgemeready.app"] as const;

const INVITE_PATH = "/invite";
const RECOVER_PATH = "/recover";

export function currentAppScheme(explicit?: string | null) {
  const given = explicit?.trim().replace(/:\/+$/, "");
  if (given) {
    return given;
  }
  const configured = Constants.expoConfig?.scheme;
  if (typeof configured === "string" && configured.trim()) {
    return configured.trim();
  }
  return APP_IDENTITIES[0].scheme;
}

export function inviteWebLink(inviteId: string, payloadToken?: string) {
  const base = `${WEB_ORIGIN}${INVITE_PATH}/${inviteId}`;
  return payloadToken ? `${base}?d=${payloadToken}` : base;
}

export function inviteAppLink(inviteId: string, payloadToken?: string, scheme?: string | null) {
  const base = `${currentAppScheme(scheme)}://invite/${inviteId}`;
  return payloadToken ? `${base}?d=${payloadToken}` : base;
}

export function recoveryWebLink(token: string) {
  return `${WEB_ORIGIN}${RECOVER_PATH}?t=${token}`;
}

export function recoveryAppLink(token: string, scheme?: string | null) {
  return `${currentAppScheme(scheme)}://recover?t=${token}`;
}

/** Turn any app scheme into an https URL so path parsing is the same for v2 and v3. */
export function normalizeToWebUrl(url: string) {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, (prefix) => {
    const name = prefix.slice(0, -3).toLowerCase();
    if (name === "http" || name === "https") {
      return prefix;
    }
    return `${WEB_ORIGIN}/`;
  });
}

export function parseWebOrAppUrl(url: string) {
  try {
    return new URL(normalizeToWebUrl(url));
  } catch {
    return null;
  }
}

export function parseRecoverToken(url: string) {
  const parsed = parseWebOrAppUrl(url);
  if (!parsed) {
    return null;
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (path.endsWith("/recover") || path === "/recover" || parsed.hostname === "recover") {
    return parsed.searchParams.get("t");
  }
  if (parsed.searchParams.has("t") && /recover/i.test(parsed.pathname + parsed.hostname)) {
    return parsed.searchParams.get("t");
  }
  return null;
}
