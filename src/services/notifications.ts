import * as Notifications from "expo-notifications";

import { shouldAllowNotifications } from "./notificationPrefs";

Notifications.setNotificationHandler({
  handleNotification: async () => {
    const gate = await shouldAllowNotifications();
    const allow = gate.allow;
    return {
      shouldShowAlert: allow,
      shouldShowBanner: allow,
      shouldShowList: allow,
      shouldPlaySound: allow,
      shouldSetBadge: false
    };
  }
});

export async function hasNotificationPermission() {
  const current = await Notifications.getPermissionsAsync();
  return Boolean(current.granted);
}

export async function readNotificationAccess(): Promise<"granted" | "denied" | "undetermined" | "unavailable"> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      return "granted";
    }
    if (current.canAskAgain === false || current.status === "denied") {
      return "denied";
    }
    return "undetermined";
  } catch {
    return "unavailable";
  }
}

export async function ensureNotificationPermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }
  if (current.canAskAgain === false) {
    return false;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}
