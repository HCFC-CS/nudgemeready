import Constants from "expo-constants";

const APP_SCHEMES = ["nudge-me-v4://", "nudge-me-v3://", "nudge-me://"];

export function schemeForVariant(variant: string | undefined) {
  if (variant === "v2") {
    return "nudge-me";
  }
  if (variant === "v3") {
    return "nudge-me-v3";
  }
  return "nudge-me-v4";
}

export function currentAppScheme() {
  const extra = Constants.expoConfig?.extra as { appVariant?: string } | undefined;
  return schemeForVariant(extra?.appVariant);
}

/** Turn a v2, v3, or v4 app link into a website URL. https links are left as they are. */
export function normalizeAppUrl(url: string) {
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  for (const scheme of APP_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return `https://nudgemeready.app/${trimmed.slice(scheme.length)}`;
    }
  }
  return trimmed;
}

export function parseRecoverToken(url: string): string | null {
  try {
    const parsed = new URL(normalizeAppUrl(url));
    const parts = parsed.pathname.split("/").filter(Boolean);
    const index = parts.findIndex((part) => part.toLowerCase() === "recover");
    const hostIsRecover = parsed.hostname.toLowerCase() === "recover";
    if (index < 0 && !hostIsRecover) {
      return null;
    }
    const query = parsed.searchParams.get("t")?.trim();
    if (query) {
      return query;
    }
    const child = index >= 0 ? parts[index + 1] : undefined;
    if (child && /^[A-Za-z0-9_-]+$/.test(child)) {
      return child;
    }
    return null;
  } catch {
    return null;
  }
}
