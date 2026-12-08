export type NotificationAccess = "granted" | "denied" | "undetermined" | "unavailable";

/** Saved on the list is not the same as a reminder the phone will deliver. */
export function notificationAccessCopy(access: NotificationAccess, preferenceOn: boolean) {
  if (access === "unavailable") {
    return {
      status: "Notifications aren’t available in this build.",
      detail: "You can still save nudges and open them here.",
      action: "none" as const
    };
  }
  if (access === "denied") {
    return {
      status: "Notifications are off in this phone’s settings.",
      detail: "Nudges still save. Open Settings if you want reminders later. We won’t ask again from here.",
      action: "settings" as const
    };
  }
  if (access === "granted" && preferenceOn) {
    return {
      status: "This phone can show reminders.",
      detail: "A saved nudge is not a guarantee it will be delivered. The phone still has to be on and allowed to notify.",
      action: "none" as const
    };
  }
  if (access === "granted") {
    return {
      status: "This phone allows notifications. Reminders in the app are off.",
      detail: "Turn on Push when you want them scheduled.",
      action: "none" as const
    };
  }
  return {
    status: "Notifications haven’t been turned on.",
    detail: "You can allow them when you want a reminder. Saving a nudge does not need this.",
    action: "request" as const
  };
}
