/**
 * Crew-assisted remote unlock.
 *
 * Flow:
 *   1. Locked phone calls requestCrewUnlock() — generates reset links locally,
 *      posts them + captain details to the worker, which emails the captain.
 *   2. Captain opens the approval link in their browser, taps "Approve".
 *   3. Locked phone calls pollCrewUnlockApproval() every few seconds.
 *      When the worker returns { status: "approved" } the app opens the reset UI.
 */

import Constants from "expo-constants";

import { createEmailResetLink } from "./appSecurity";

type ExtraConfig = {
  passwordResetApiUrl?: string;
  passwordResetApiSecret?: string;
};

export type CrewUnlockStatus = "pending" | "approved" | "expired" | "unavailable";

export type RequestCrewUnlockResult = {
  ok: boolean;
  token?: string;
  expiresIn?: number;
  /** Human-readable next step for the user. */
  message: string;
};

function getApiUrl(): string | undefined {
  const extra = Constants.expoConfig?.extra as ExtraConfig | undefined;
  const url = extra?.passwordResetApiUrl?.trim();
  return url || undefined;
}

function getApiSecret(): string | undefined {
  const extra = Constants.expoConfig?.extra as ExtraConfig | undefined;
  return extra?.passwordResetApiSecret?.trim() || undefined;
}

function workerOrigin(apiUrl: string) {
  return apiUrl.replace(/\/reset\/?$/, "").replace(/\/+$/, "");
}

/**
 * Asks the worker to email the captain an approval link.
 * Returns the polling token so the app can check for approval.
 */
export async function requestCrewUnlock(input: {
  captainName: string;
  captainEmail: string;
  userName: string;
}): Promise<RequestCrewUnlockResult> {
  const apiUrl = getApiUrl();
  const apiSecret = getApiSecret();
  if (!apiUrl || !apiSecret) {
    return {
      ok: false,
      message:
        "The remote unlock service isn't set up yet. Ask your captain to email support@nudgemeready.app directly."
    };
  }

  // Generate the reset links on this device so the token is tied to this phone.
  const reset = await createEmailResetLink();

  const response = await fetch(`${workerOrigin(apiUrl)}/request-unlock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Nudge-Secret": apiSecret
    },
    body: JSON.stringify({
      captainName: input.captainName,
      captainEmail: input.captainEmail,
      userName: input.userName,
      webLink: reset.webLink,
      appLink: reset.appLink
    })
  });

  if (!response.ok) {
    return { ok: false, message: "Could not reach the unlock service. Check your internet connection." };
  }

  const data = (await response.json()) as { ok?: boolean; expiresIn?: number; emailSent?: boolean; token?: string };
  const minutes = Math.round((data.expiresIn ?? 900) / 60);

  return {
    ok: true,
    token: data.token,
    expiresIn: data.expiresIn,
    message: data.emailSent
      ? `An approval email has been sent to ${input.captainName}. Once they approve, this screen will update automatically. The link expires in ${minutes} minutes.`
      : `The request was sent to ${input.captainName}. Once they approve, this screen will update. The link expires in ${minutes} minutes.`
  };
}

/**
 * Polls the worker for the approval status of a crew-unlock request.
 * Call this every 4–5 seconds after requestCrewUnlock() succeeds.
 */
export async function pollCrewUnlockApproval(token: string): Promise<CrewUnlockStatus> {
  const apiUrl = getApiUrl();
  if (!apiUrl || !token) return "unavailable";

  try {
    const response = await fetch(`${workerOrigin(apiUrl)}/check-unlock?t=${encodeURIComponent(token)}`, {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return "pending";
    const data = (await response.json()) as { status?: string };
    if (data.status === "approved") return "approved";
    if (data.status === "expired") return "expired";
    return "pending";
  } catch {
    return "pending";
  }
}
