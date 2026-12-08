import { findAffiliatePartner, applyAffiliateParams, partnerHasLiveProgramme, type AffiliatePartnerConfig } from "./affiliateLinks";

export const AFFILIATE_COMMISSION_LABEL = "Affiliate link — we may earn a commission if you buy.";
export const ORDINARY_LINK_LABEL = "These open ordinary web pages. They are not affiliate links.";

const EXTRA_HOSTS = [
  "nudgemeready.app",
  "wa.me",
  "google.com",
  "waze.com",
  "gov.uk",
  "heathrow.com",
  "gatwickairport.com",
  "stanstedairport.com",
  "tfl.gov.uk"
];

function hostAllowed(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (EXTRA_HOSTS.some((entry) => host === entry || host.endsWith(`.${entry}`))) {
    return true;
  }
  return Boolean(findAffiliatePartner(`https://${host}/`));
}

export function partnerIsMonetised(partner: AffiliatePartnerConfig | undefined): boolean {
  return partnerHasLiveProgramme(partner);
}

/**
 * Prepare one explicit outbound open.
 * Unconfigured partners stay ordinary HTTPS links.
 * Private text must not be present in the query string.
 */
export function prepareOutboundUrl(
  url: string,
  privateText: string[] = []
): { ok: true; url: string; monetised: boolean; disclosure: string } | { ok: false; reason: "invalid" | "https" | "host" | "private" } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "https" };
  }
  if (!hostAllowed(parsed.hostname)) {
    return { ok: false, reason: "host" };
  }
  const query = `${parsed.search}${parsed.pathname}`.toLowerCase();
  for (const secret of privateText) {
    const needle = secret.trim().toLowerCase();
    if (needle.length > 3 && query.includes(needle)) {
      return { ok: false, reason: "private" };
    }
  }
  const partner = findAffiliatePartner(url);
  const monetised = partnerIsMonetised(partner);
  const next = monetised && partner ? applyAffiliateParams(url, partner) : stripUnapprovedParams(url);
  return {
    ok: true,
    url: next,
    monetised,
    disclosure: monetised ? AFFILIATE_COMMISSION_LABEL : ORDINARY_LINK_LABEL
  };
}

function stripUnapprovedParams(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of ["tag", "aid", "Aff", "AFFCID", "MDPCID", "uclick_id", "mkcid", "mkrid", "si", "utm_medium", "utm_campaign", "clickref"]) {
      if (!parsed.searchParams.get(key)) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
