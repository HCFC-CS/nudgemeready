import { Platform } from "react-native";

/**
 * EAS Update client. Do not import expo-updates at App load — native
 * check-on-launch is already disabled. JS waits until after the first paint
 * so splash / registration is not blocked, and we never reload mid-session.
 */
type ExpoUpdates = typeof import("expo-updates");

export type RemoteUpdateClient = {
  isEnabled: boolean;
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync: () => Promise<{ isNew: boolean }>;
};

export type RemoteUpdateResult = "skipped" | "none" | "downloaded" | "failed";

export type InstalledBuildFacts = {
  appVersion: string;
  nativeBuild: string;
  runtimeVersion: string;
  updateId: string | null;
  embedded: boolean;
  updatesEnabled: boolean;
};

export function describeInstalledBuild(facts: InstalledBuildFacts) {
  return [
    { label: "App version", value: facts.appVersion || "Not available in this build" },
    { label: "Native build", value: facts.nativeBuild || "Not available in this build" },
    { label: "Runtime version", value: facts.runtimeVersion || "Not available in this build" },
    {
      label: "Update",
      value: !facts.updateId || facts.embedded ? "Included with this build" : facts.updateId
    }
  ];
}

export function updateCheckMessage(result: RemoteUpdateResult) {
  if (result === "downloaded") {
    return "An update is ready. It applies the next time you open the app. Your current edits stay.";
  }
  if (result === "none") {
    return "This build is up to date.";
  }
  if (result === "skipped") {
    return "Updates aren't available in this build.";
  }
  return "Couldn't check just now. You can try again when you're online.";
}

export function updateCheckBlockedReason(hasUnsavedEdits: boolean) {
  if (hasUnsavedEdits) {
    return "Save your settings first, then check for updates. Your edits stay on this screen.";
  }
  return null;
}

let loaded: Promise<ExpoUpdates> | null = null;
let syncStarted = false;

function waitAfterPaint(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const start = () => setTimeout(resolve, ms);
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => requestAnimationFrame(start));
    } else {
      start();
    }
  });
}

export async function syncRemoteUpdate(client: RemoteUpdateClient): Promise<RemoteUpdateResult> {
  if (!client.isEnabled) {
    return "skipped";
  }
  try {
    const check = await client.checkForUpdateAsync();
    if (!check.isAvailable) {
      return "none";
    }
    const fetched = await client.fetchUpdateAsync();
    return fetched.isNew ? "downloaded" : "none";
  } catch {
    return "failed";
  }
}

async function loadExpoUpdates(): Promise<ExpoUpdates | null> {
  if (Platform.OS === "web") {
    return null;
  }
  if (!loaded) {
    loaded = import("expo-updates");
  }
  return loaded;
}

/**
 * Download a published JS update after the branded shell has painted.
 * The next cold start applies it — we do not reload mid-session (registration
 * and PIN setup must not be interrupted).
 */
export async function readInstalledBuildFacts(): Promise<InstalledBuildFacts> {
  const constantsModule = await import("expo-constants");
  const constants = constantsModule.default;
  const appVersion = constants.expoConfig?.version ?? "";
  const native = constants as { nativeBuildVersion?: string };
  const nativeBuild =
    native.nativeBuildVersion || constants.expoConfig?.ios?.buildNumber || constants.expoConfig?.android?.versionCode?.toString() || "";
  const empty: InstalledBuildFacts = {
    appVersion,
    nativeBuild,
    runtimeVersion: "",
    updateId: null,
    embedded: true,
    updatesEnabled: false
  };
  if (Platform.OS === "web") {
    return empty;
  }
  try {
    const Updates = await loadExpoUpdates();
    if (!Updates?.isEnabled) {
      return empty;
    }
    return {
      appVersion,
      nativeBuild,
      runtimeVersion: Updates.runtimeVersion ?? "",
      updateId: Updates.updateId,
      embedded: Updates.isEmbeddedLaunch,
      updatesEnabled: true
    };
  } catch {
    return empty;
  }
}

/** Check and download only. The next cold start applies the update. This does not reload. */
export async function checkForAppUpdate(): Promise<RemoteUpdateResult> {
  if (Platform.OS === "web") {
    return "skipped";
  }
  try {
    const Updates = await loadExpoUpdates();
    if (!Updates) {
      return "skipped";
    }
    return syncRemoteUpdate(Updates);
  } catch {
    return "failed";
  }
}

export function installOtaUpdateSync() {
  if (syncStarted || Platform.OS === "web") {
    return;
  }
  syncStarted = true;
  void waitAfterPaint(2000)
    .then(() => loadExpoUpdates())
    .then((Updates) => {
      if (!Updates) {
        return "skipped" as const;
      }
      return syncRemoteUpdate(Updates);
    })
    .catch(() => "failed" as const);
}
