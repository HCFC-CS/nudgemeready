import { classifyCaptureText } from "./classifyCaptureText";
import { resolveSomethingElse } from "./nudgeIntentCatalog";
import { shouldScheduleTimedNudge } from "./timedNudge";
import { formatNudgeWhen, whenIsoFromFields } from "./quickCapture";

export function buildCapturePreview(
  text: string,
  installedPackIds: string[] = [],
  options?: { fillMissingWhen?: boolean }
) {
  const classified = classifyCaptureText(text);
  const resolved = resolveSomethingElse(text, installedPackIds, options);
  const whenIso = whenIsoFromFields(resolved.suggestedFields);
  const inferredWhen = !classified.extractedDate && !classified.extractedTime;

  return {
    title: resolved.title,
    type: resolved.itemType,
    packId: resolved.packId,
    intent: resolved.intent,
    resolved,
    classified,
    whenIso,
    whenLabel: formatNudgeWhen(whenIso),
    inferredWhen,
    needsWhenClarification: Boolean(whenIso && isPastWhen(whenIso) && !inferredWhen),
    confidence: classified.confidence
  };
}

export function isPastWhen(iso?: string, now = new Date()) {
  if (!iso) {
    return false;
  }
  const at = new Date(iso);
  return !Number.isNaN(at.getTime()) && at.getTime() <= now.getTime();
}

export function canPromiseSavedNudge(options: {
  pushEnabled: boolean;
  permissionGranted: boolean;
  whenIso?: string;
  now?: Date;
}) {
  if (!options.pushEnabled || !options.permissionGranted || !options.whenIso) {
    return false;
  }
  return shouldScheduleTimedNudge(
    { status: "open", reminderDate: options.whenIso },
    options.now ?? new Date()
  );
}

/** Saving a nudge is not the same as a reminder being switched on. */
export function captureSavedCopy(options: {
  title: string;
  whenLabel: string;
  whenIso?: string;
  pushEnabled: boolean;
  permissionGranted: boolean;
  now?: Date;
}) {
  const saved = `“${options.title}” is saved.`;
  if (canPromiseSavedNudge(options)) {
    return {
      canPromise: true,
      body: `${saved} We’ll nudge you ${options.whenLabel}.`
    };
  }
  if (!options.pushEnabled || !options.permissionGranted) {
    return {
      canPromise: false,
      body: `${saved} It is on your list. Notifications are not on, so there won’t be a reminder unless you turn them on.`
    };
  }
  if (isPastWhen(options.whenIso, options.now)) {
    return {
      canPromise: false,
      body: `${saved} That time has already passed, so it stays on your list without a reminder.`
    };
  }
  return {
    canPromise: false,
    body: `${saved} It is on your list.`
  };
}

/** Keep dates from the original words even if the person edited the title. */
export function resolveCaptureSave(originalText: string, title: string, installedPackIds: string[] = []) {
  const source = originalText.trim() || title.trim();
  const resolved = resolveSomethingElse(source, installedPackIds);
  return {
    ...resolved,
    title: title.trim() || resolved.title
  };
}
