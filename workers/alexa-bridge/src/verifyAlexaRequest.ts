/**
 * Amazon Alexa skill request verification.
 * https://developer.amazon.com/en-US/docs/alexa/custom-skills/host-a-custom-skill-as-a-web-service.html
 */
import { createVerify, X509Certificate } from "node:crypto";

const TIMESTAMP_TOLERANCE_MS = 150 * 1000;

export function isValidAlexaCertUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") {
      return false;
    }
    if (parsed.hostname !== "s3.amazonaws.com") {
      return false;
    }
    if (parsed.port && parsed.port !== "443") {
      return false;
    }
    return parsed.pathname.startsWith("/echo.api/");
  } catch {
    return false;
  }
}

export function isAlexaTimestampFresh(rawBody: string, now = Date.now()) {
  try {
    const parsed = JSON.parse(rawBody) as { request?: { timestamp?: string } };
    const stamp = parsed.request?.timestamp;
    if (!stamp) {
      return false;
    }
    const at = Date.parse(stamp);
    if (Number.isNaN(at)) {
      return false;
    }
    return Math.abs(now - at) <= TIMESTAMP_TOLERANCE_MS;
  } catch {
    return false;
  }
}

function certNamesEchoApi(cert: X509Certificate) {
  const haystack = `${cert.subject}\n${cert.subjectAltName ?? ""}`;
  return haystack.toLowerCase().includes("echo-api.amazon.com");
}

export async function verifyAlexaRequestSignature(request: Request, rawBody: string): Promise<boolean> {
  const certUrl =
    request.headers.get("SignatureCertChainUrl") ?? request.headers.get("signaturecertchainurl") ?? "";
  const signature = request.headers.get("Signature") ?? request.headers.get("signature") ?? "";
  if (!isValidAlexaCertUrl(certUrl) || !signature || !rawBody) {
    return false;
  }
  if (!isAlexaTimestampFresh(rawBody)) {
    return false;
  }

  const certResponse = await fetch(certUrl);
  if (!certResponse.ok) {
    return false;
  }
  const pem = await certResponse.text();
  let cert: X509Certificate;
  try {
    cert = new X509Certificate(pem);
  } catch {
    return false;
  }

  const now = new Date();
  if (now < new Date(cert.validFrom) || now > new Date(cert.validTo)) {
    return false;
  }
  if (!certNamesEchoApi(cert)) {
    return false;
  }

  try {
    const verifier = createVerify("SHA1");
    verifier.update(rawBody);
    verifier.end();
    return verifier.verify(cert.publicKey, signature, "base64");
  } catch {
    return false;
  }
}
