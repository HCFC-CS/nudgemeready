import { classifyCaptureText } from "./classifyCaptureText";
import { createItem } from "./nudgeItems";
import { isBareRemindMe } from "./quickCapture";
import type { NudgeCreator, NudgeItem, NudgeItemInput } from "../types/nudge";

export const SIRI_SAVED_CONFIRMATION = "Saved.";
export const SIRI_ALREADY_SAVED_CONFIRMATION = "Already saved.";
export const SIRI_SAVE_FAILED_CONFIRMATION = "I couldn't save that.";
export const SIRI_ASK_TITLE = "What should I remember?";
export const SIRI_ASK_TIME = "What time?";
export const SIRI_ASK_CLOCK = "Morning or evening?";

export type SiriNudgeRequest = {
  invocationId: string;
  utterance: string;
};

let heldRequest: SiriNudgeRequest | null = null;

/** Keep one spoken capture in memory until the app lock is clear. Not written to disk. */
export function holdSiriNudge(request: SiriNudgeRequest) {
  heldRequest = request;
}

export function takeHeldSiriNudge(): SiriNudgeRequest | null {
  const next = heldRequest;
  heldRequest = null;
  return next;
}

export type SiriNudgePlan =
  | { action: "duplicate"; confirmation: string }
  | { action: "ask"; question: string; draft: string }
  | { action: "save"; item: NudgeItemInput; confirmation: string };

/** Morning or evening beside a clock, such as “at 3 in the evening”. */
function periodMeridiem(text: string): "am" | "pm" | undefined {
  if (/\b(?:evening|tonight|afternoon)\b/i.test(text)) {
    return "pm";
  }
  if (/\bmorning\b/i.test(text)) {
    return "am";
  }
  return undefined;
}

/** A clock without am/pm, such as “at 3” or “at 3:30”. 15:00 and “at 3pm” are specific enough. */
export function hasAmbiguousClock(text: string): boolean {
  const match = text.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/i);
  if (!match) {
    return false;
  }
  const after = text.slice((match.index ?? 0) + match[0].length);
  if (/^\s*(?:am|pm)\b/i.test(after)) {
    return false;
  }
  const hour = Number(match[1]);
  if (hour > 12 || periodMeridiem(text)) {
    return false;
  }
  return true;
}

/** Turn “at 3 in the evening” into “at 3pm” so the shared parser keeps 3, not a guessed 7pm. */
function withResolvedClock(text: string): string {
  const meridiem = periodMeridiem(text);
  if (!meridiem) {
    return text;
  }
  return text.replace(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/i, (_full, hour: string, minute?: string) => {
    const clock = minute ? `${hour}:${minute}` : hour;
    return `at ${clock}${meridiem}`;
  });
}

export function parseSiriNudgeUrl(url: string): SiriNudgeRequest | null {
  const candidate = url.includes("://") ? url : `https://siri.local/${url.replace(/^\//, "")}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const pathName = parsed.pathname.replace(/\/+$/, "").toLowerCase();
  const isSiri = host === "siri-nudge" || pathName === "/siri-nudge" || pathName.endsWith("/siri-nudge");
  if (!isSiri) {
    return null;
  }
  const invocationId = parsed.searchParams.get("id")?.trim() ?? "";
  const utterance = parsed.searchParams.get("text")?.trim() ?? "";
  if (!invocationId || !utterance) {
    return null;
  }
  return { invocationId, utterance };
}

function dayStamp(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function atLocal(day: string, clock: string): string | undefined {
  const [year, month, dayNum] = day.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  const at = new Date(year, month - 1, dayNum, hour, minute, 0, 0);
  if (Number.isNaN(at.getTime())) {
    return undefined;
  }
  return at.toISOString();
}

/**
 * Turn one spoken capture into a core nudge, or a question.
 * A missing time is left blank. A named day without a time is asked, not guessed.
 */
export function planSiriNudgeCapture(
  request: SiriNudgeRequest,
  existing: NudgeItem[],
  actor: NudgeCreator,
  now = new Date()
): SiriNudgePlan {
  const invocationId = request.invocationId.trim();
  const utterance = request.utterance.trim();
  if (
    invocationId &&
    existing.some((item) => item.id === invocationId || item.siriInvocationId === invocationId)
  ) {
    return { action: "duplicate", confirmation: SIRI_ALREADY_SAVED_CONFIRMATION };
  }

  if (!utterance || isBareRemindMe(utterance)) {
    return { action: "ask", question: SIRI_ASK_TITLE, draft: utterance };
  }
  if (hasAmbiguousClock(utterance)) {
    return { action: "ask", question: SIRI_ASK_CLOCK, draft: utterance };
  }

  const classified = classifyCaptureText(withResolvedClock(utterance));
  const title = classified.title.trim();
  if (!title || title === "Something for later") {
    return { action: "ask", question: SIRI_ASK_TITLE, draft: utterance };
  }
  if (classified.extractedDate && !classified.extractedTime) {
    return { action: "ask", question: SIRI_ASK_TIME, draft: utterance };
  }

  const when = classified.extractedTime
    ? atLocal(classified.extractedDate ?? dayStamp(now), classified.extractedTime)
    : undefined;

  const item: NudgeItemInput = {
    id: invocationId,
    siriInvocationId: invocationId,
    title,
    type: classified.type,
    createdBy: actor,
    notes: utterance,
    repeatRule: classified.repeatRule,
    contactName: classified.suggestedFields.contactName
  };
  if (when && (classified.type === "appointment" || classified.type === "event")) {
    item.startDate = when;
    item.dueDate = when;
    item.reminderDate = when;
  } else if (when) {
    item.reminderDate = when;
    item.dueDate = when;
  }

  return { action: "save", item, confirmation: SIRI_SAVED_CONFIRMATION };
}

/** True while the spoken follow-up still does not answer the question Siri asked. */
export function siriFollowUpStillNeeded(question: string, text: string): boolean {
  const plan = planSiriNudgeCapture(
    { invocationId: "follow-up", utterance: text },
    [],
    { type: "nudgee", id: "nudgee", name: "You" }
  );
  return plan.action === "ask" && plan.question === question;
}

/** Build the item the same way the rest of the app does, without a pack link. */
export function siriItemFromPlan(item: NudgeItemInput, now = new Date()): NudgeItem {
  return createItem({ ...item, sourcePackId: undefined, sourceTemplateId: undefined }, now);
}
