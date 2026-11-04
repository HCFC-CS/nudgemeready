import { getEncryptedItem, setEncryptedItem } from "./encryptedStorage";

const APP_PREFERENCES_KEY = "nudge-me:app-preferences";

export type AppPreferences = {
  pushNotifications: boolean;
  /** Hide nudge titles and notes on the lock-screen banner. */
  hideLockScreenContent: boolean;
  emailNotifications: boolean;
  quietHours: boolean;
  dailySummary: boolean;
  contactsEnabled: boolean;
  cloudBackup: boolean;
  tone: string;
  appearance: string;
  voiceLanguage?: string;
  voicePitch?: number;
  voiceRate?: number;
  characterKey?: string;
  characterName?: string;
  characterAvatar?: string;
  focusTimer: string;
  defaultReminder: string;
  voiceCapture: boolean;
  readAloud: boolean;
  preferredCalendarId?: string;
  /** When true, phone Calendar events are pulled into the app as appointments/events. */
  importFromPhoneCalendar: boolean;
};

export const defaultAppPreferences: AppPreferences = {
  pushNotifications: false,
  hideLockScreenContent: false,
  emailNotifications: false,
  quietHours: true,
  dailySummary: false,
  contactsEnabled: true,
  cloudBackup: false,
  tone: "Gentle",
  appearance: "System",
  focusTimer: "25",
  defaultReminder: "Morning",
  voiceCapture: true,
  readAloud: true,
  preferredCalendarId: undefined,
  importFromPhoneCalendar: false
};

export async function loadAppPreferences(): Promise<AppPreferences> {
  const raw = await getEncryptedItem(APP_PREFERENCES_KEY);
  if (!raw) {
    return defaultAppPreferences;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return { ...defaultAppPreferences, ...parsed };
  } catch {
    return defaultAppPreferences;
  }
}

const preferenceListeners = new Set<(preferences: AppPreferences) => void>();

export function subscribeAppPreferences(listener: (preferences: AppPreferences) => void) {
  preferenceListeners.add(listener);
  return () => {
    preferenceListeners.delete(listener);
  };
}

export async function saveAppPreferences(preferences: AppPreferences) {
  await setEncryptedItem(APP_PREFERENCES_KEY, JSON.stringify(preferences));
  for (const listener of preferenceListeners) {
    listener(preferences);
  }
}
