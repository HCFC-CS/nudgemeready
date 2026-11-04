import type { AppPreferences } from "./appPreferencesStorage";

export const PRIVATE_NOTIFICATION_TITLE = "Nudge me Ready";
export const PRIVATE_NOTIFICATION_BODY = "You have a reminder.";

export function lockScreenNotificationCopy(
  prefs: Pick<AppPreferences, "hideLockScreenContent">,
  title: string,
  body: string
) {
  if (prefs.hideLockScreenContent) {
    return { title: PRIVATE_NOTIFICATION_TITLE, body: PRIVATE_NOTIFICATION_BODY };
  }
  return { title, body };
}
