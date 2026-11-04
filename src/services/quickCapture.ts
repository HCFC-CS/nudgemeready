import type { NudgeItemType } from "../types/nudge";
import type { CaptureSuggestedFields } from "./classifyCaptureText";
import { formatWhenLabel } from "./reminderDates";

/**
 * A calm default “when” if the person did not pick a time.
 * Before evening → later today around 18:00 (or +2h if 18:00 is too soon).
 * Late evening → tomorrow morning.
 */
export function defaultWhenIso(now = new Date()): string {
  const later = new Date(now);
  later.setSeconds(0, 0);
  if (now.getHours() < 18) {
    const six = new Date(later);
    six.setHours(18, 0, 0, 0);
    if (six.getTime() <= now.getTime() + 30 * 60 * 1000) {
      later.setTime(now.getTime() + 2 * 60 * 60 * 1000);
      later.setSeconds(0, 0);
    } else {
      later.setHours(18, 0, 0, 0);
    }
  } else if (now.getHours() < 20) {
    later.setTime(now.getTime() + 2 * 60 * 60 * 1000);
    later.setSeconds(0, 0);
  } else {
    later.setDate(later.getDate() + 1);
    later.setHours(9, 0, 0, 0);
  }
  return later.toISOString();
}

/** A time we can read is kept, including one that has already passed. */
export function ensureFutureWhen(iso: string, now = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return defaultWhenIso(now);
  }
  return at.toISOString();
}

function firstWhen(fields: CaptureSuggestedFields): string | undefined {
  return fields.reminderDate || fields.startDate || fields.dueDate;
}

/**
 * Fill a when only when the person did not give one.
 * A date or time they stated, including one already in the past, stays as they said it.
 */
export function applyDefaultWhen(
  fields: CaptureSuggestedFields,
  type: NudgeItemType,
  now = new Date()
): CaptureSuggestedFields {
  if (firstWhen(fields)) {
    return fields;
  }
  const iso = defaultWhenIso(now);

  if (type === "appointment" || type === "event") {
    return {
      ...fields,
      startDate: iso,
      dueDate: iso,
      reminderDate: iso
    };
  }

  return {
    ...fields,
    reminderDate: iso,
    dueDate: type === "reminder" ? fields.dueDate : iso
  };
}

/** A bare “remind me” is not a finished capture. */
export function planCaptureFinish(title: string, promptTitle?: string): "save" | "details" | "stay" {
  if (isBareRemindMe(title) || nextAfterQuickCapture(title, promptTitle) === "add") {
    return "stay";
  }
  if (nextAfterQuickCapture(title, promptTitle) === "details") {
    return "details";
  }
  return "save";
}

/** The second tap while a save is already underway must not create another nudge. */
export function acceptCaptureSave(inFlight: boolean) {
  if (inFlight) {
    return { accepted: false, inFlight: true };
  }
  return { accepted: true, inFlight: true };
}

export function isUnfinishedPromptTitle(title: string, promptTitle?: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) {
    return true;
  }
  if (!promptTitle) {
    return false;
  }
  const isPrompt = /[\s:]$/.test(promptTitle);
  if (!isPrompt) {
    return false;
  }
  return trimmed === promptTitle.trim();
}

/** “Remind me” on its own names no thing to remember. */
export function isBareRemindMe(text: string): boolean {
  const trimmed = text
    .trim()
    .replace(/[.!?…,]+$/g, "")
    .trim()
    .toLowerCase();
  return trimmed === "remind me" || trimmed === "remind me to";
}

export function canQuickSave(title: string, promptTitle?: string): boolean {
  return !isUnfinishedPromptTitle(title, promptTitle);
}

/** Where Add should go after this title. A bare “remind me” stays on the add page. */
export function nextAfterQuickCapture(title: string, promptTitle?: string): "add" | "details" | "today" {
  if (isBareRemindMe(title)) {
    return "add";
  }
  if (!canQuickSave(title, promptTitle)) {
    return "details";
  }
  return "today";
}

export function formatNudgeWhen(iso?: string): string {
  if (!iso) {
    return "later today";
  }
  return formatWhenLabel(iso) || "later today";
}

export function whenIsoFromFields(fields: CaptureSuggestedFields): string | undefined {
  return firstWhen(fields);
}
