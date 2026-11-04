import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";

import { defaultAppPreferences, loadAppPreferences } from "./appPreferencesStorage";
import { getEncryptedItem } from "./encryptedStorage";

const EXPORT_KEYS = [
  "do-enough-done:profile",
  "nudge-me:nudge-items-v2",
  "nudge-me:nudge-items-v1",
  "nudge-me:app-preferences",
  "nudge-me:crew-store-v4",
  "nudge-me:crew-store-v3",
  "nudge-me:budget-v1",
  "nudge-me:ready4-planner-v1",
  "nudge-me:ready-packs-v1",
  "nudge-me:ready-pack-entitlements-v1",
  "nudge-me:reward-bank-v1",
  "nudge-me:home-settings-v2",
  "nudge-me:home-settings",
  "nudge-me:pay-later-settings-v1",
  "nudge-me:favorite-contacts",
  "nudge-me:help-request-queue"
] as const;

const ERASE_KEYS = [
  ...EXPORT_KEYS,
  "nudge-me:alexa-link-v1",
  "nudge-me:iap-app-user-id:v1",
  "nudge-me:security-lock-prompt-v1",
  "nudge.voiceCapture.enabled",
  "nudge.voice.readAloud.enabled"
];

const SECURE_ERASE_KEYS = [
  "nudge.security.lockEnabled",
  "nudge.security.biometricsEnabled",
  "nudge.security.lockOnBackground",
  "nudge.security.pinHash",
  "nudge.security.pinSalt",
  "nudge.security.credentialType",
  "nudge.security.recoveryHash",
  "nudge.security.recoverySalt",
  "nudge.security.recoveryEmail",
  "nudge.security.resetTokenHash",
  "nudge.security.resetTokenSalt",
  "nudge.security.resetTokenExpires",
  "nudge.security.dataKey.v1"
];

function tryParse(raw: string | null) {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

export async function buildLocalDataExport() {
  const sections: Record<string, unknown> = {};
  for (const key of EXPORT_KEYS) {
    sections[key] = tryParse(await getEncryptedItem(key));
  }
  const prefs = await loadAppPreferences();
  return {
    exportedAt: new Date().toISOString(),
    app: "Nudge me Ready",
    note: "This file is a copy of data stored on this phone. Keep it private.",
    preferences: prefs ?? defaultAppPreferences,
    stores: sections
  };
}

export async function shareLocalDataExport() {
  const payload = await buildLocalDataExport();
  const directory = FileSystem.cacheDirectory;
  if (!directory) {
    throw new Error("Could not write an export file on this device.");
  }
  const path = `${directory}nudge-me-ready-export.json`;
  await FileSystem.writeAsStringAsync(path, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8
  });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing is not available on this device.");
  }
  await Sharing.shareAsync(path, {
    mimeType: "application/json",
    dialogTitle: "Export Nudge me Ready data"
  });
}

export async function eraseLocalAppData() {
  await Promise.all(ERASE_KEYS.map((key) => AsyncStorage.removeItem(key)));
  await Promise.all(
    SECURE_ERASE_KEYS.map((key) => SecureStore.deleteItemAsync(key).catch(() => undefined))
  );
  const attachmentsRoot = FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}nudge-attachments/`
    : null;
  if (attachmentsRoot) {
    try {
      const info = await FileSystem.getInfoAsync(attachmentsRoot);
      if (info.exists) {
        await FileSystem.deleteAsync(attachmentsRoot, { idempotent: true });
      }
    } catch {
      // Best-effort file wipe.
    }
  }
}
