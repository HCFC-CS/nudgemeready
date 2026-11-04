import "react-native-gesture-handler";
import "./src/services/leavingHomeGeofence";
import "./src/services/payLaterGeofence";

import * as ExpoLinking from "expo-linking";
import { NavigationContainer, getStateFromPath as defaultGetStateFromPath, type LinkingOptions } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppProviders } from "./src/AppProviders";
import { AppLockGate } from "./src/components/AppLockGate";
import { AppSecurityProvider } from "./src/hooks/useAppSecurity";
import { useLeavingHomeMonitor } from "./src/hooks/useLeavingHomeMonitor";
import { usePayLaterMonitor } from "./src/hooks/usePayLaterMonitor";
import { usePhoneCalendarImport } from "./src/hooks/usePhoneCalendarImport";
import { useSpeakingReminderNotifications } from "./src/hooks/useSpeakingReminderNotifications";
import { navigationRef } from "./src/navigation/navigationRef";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { getScreenshotInitialState, getScreenshotScreenId } from "./src/navigation/screenshotState";
import { parseInviteFromUrl } from "./src/services/crewInvites";
import { APP_IDENTITIES, parseWebOrAppUrl } from "./src/services/appLinks";
import {
  isDeepLinkLockActive,
  stashPendingInvite,
  stashPendingRecoverToken
} from "./src/services/pendingDeepLinks";
import { colors } from "./src/theme/theme";
import type { RootStackParamList } from "./src/types/navigation";

function extractInviteParams(url: string) {
  const parsed = parseInviteFromUrl(url);
  if (!parsed.inviteId) {
    return null;
  }
  const payload = parseWebOrAppUrl(url)?.searchParams.get("d") ?? undefined;
  return { inviteId: parsed.inviteId, payload };
}

function extractRecoverToken(url: string) {
  const parsed = parseWebOrAppUrl(url);
  if (!parsed) {
    return null;
  }
  const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
  if (path.endsWith("/recover") || path === "/recover" || parsed.hostname === "recover") {
    return parsed.searchParams.get("t");
  }
  return null;
}

const appLinking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    ExpoLinking.createURL("/"),
    ...APP_IDENTITIES.map((identity) => `${identity.scheme}://`),
    "https://nudgemeready.app",
    "https://www.nudgemeready.app"
  ],
  config: {
    screens: {
      AcceptInvite: "invite/:inviteId",
      Splash: "splash",
      Settings: "settings",
      LegalInfo: "legal",
      CrewHub: "crew",
      InviteCrew: "invite-crew",
      Tabs: {
        path: "",
        screens: {
          Home: "home",
          Capture: "capture",
          Today: "today",
          Focus: "focus",
          More: "more"
        }
      }
    }
  },
  getStateFromPath(path, options) {
    const url = path.includes("://") ? path : `https://nudgemeready.app/${path.replace(/^\//, "")}`;
    const recoverToken = extractRecoverToken(url);
    if (recoverToken) {
      if (isDeepLinkLockActive()) {
        stashPendingRecoverToken(recoverToken);
      }
      return {
        routes: [{ name: "Splash", params: { recoverToken } }]
      };
    }
    const invite = extractInviteParams(url);
    if (invite) {
      if (isDeepLinkLockActive()) {
        stashPendingInvite(invite);
        return {
          routes: [{ name: "Splash" }]
        };
      }
      return {
        routes: [{ name: "AcceptInvite", params: invite }]
      };
    }
    if (isDeepLinkLockActive()) {
      // Keep locked users on Splash for other deep links (settings, etc.).
      return {
        routes: [{ name: "Splash" }]
      };
    }
    return defaultGetStateFromPath(path, options);
  }
};

function AppContent() {
  useSpeakingReminderNotifications();
  useLeavingHomeMonitor();
  usePayLaterMonitor();
  usePhoneCalendarImport();

  return (
    <>
      <StatusBar style="dark" backgroundColor={colors.background} />
      <RootNavigator />
    </>
  );
}

export default function App() {
  const screenshotScreenId = Platform.OS === "web" ? getScreenshotScreenId() : undefined;
  const initialState = screenshotScreenId ? getScreenshotInitialState(screenshotScreenId) : undefined;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppSecurityProvider bypassLock={Boolean(screenshotScreenId)}>
          <AppProviders>
            <AppLockGate>
              <NavigationContainer
                ref={navigationRef}
                initialState={initialState}
                linking={screenshotScreenId ? undefined : appLinking}
              >
                <AppContent />
              </NavigationContainer>
            </AppLockGate>
          </AppProviders>
        </AppSecurityProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
