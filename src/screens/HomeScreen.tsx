import { useNavigation } from "@react-navigation/native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { HorizonEntryCard } from "../components/HorizonEntryCard";
import { RewardGlance } from "../components/RewardGlance";
import { WeeklyReviewCard } from "../components/WeeklyReviewCard";
import { SoftCard, PageHeader, PrimaryButton, SecondaryButton, SectionHeading } from "../components/NudgeComponents";
import { Screen } from "../components/Screen";
import { AppText } from "../components/Text";
import { useAppSecurity } from "../hooks/useAppSecurity";
import { useCrew } from "../hooks/useCrew";
import { useNudgeHorizon } from "../hooks/useNudgeHorizon";
import { useNudgeItems } from "../hooks/useNudgeItems";
import { useProfile } from "../hooks/useProfile";
import { READY_4_LABEL, READY_PACKS_SHOP_LABEL } from "../content/ready4Copy";
import { useReadyPacks } from "../hooks/useReadyPacks";
import { getPlannerConfig } from "../services/ready4PlannerConfigs";
import { loadAppPreferences, saveAppPreferences } from "../services/appPreferencesStorage";
import { fetchPhoneCalendarNudgeDrafts, mergePhoneCalendarDrafts, ensureCalendarPermission } from "../services/calendarSync";
import { useNudgeActor } from "../hooks/useNudgeActor";
import {
  dismissSecurityLockPrompt,
  loadSecurityLockPromptState
} from "../services/securityLockPrompt";
import { colors, radii, spacing } from "../theme/theme";

function greetingForNow(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

export function HomeScreen() {
  const navigation = useNavigation<any>();
  const { profile } = useProfile();
  const { isSupporterOnly, activeProfile, enableOwnNudgeWorld } = useCrew();
  const { items: nudges, replaceItems, loadError, clearLoadError } = useNudgeItems();
  const actor = useNudgeActor();
  const { packs, isInstalled } = useReadyPacks();
  const { homePeek, isReady: horizonReady } = useNudgeHorizon();
  const { settings, isReady: securityReady } = useAppSecurity();
  const [showLockTip, setShowLockTip] = useState(false);
  const [showCalendarInvite, setShowCalendarInvite] = useState(false);
  const [calendarBusy, setCalendarBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!securityReady) {
      return;
    }
    if (settings.lockEnabled && settings.hasCredential) {
      setShowLockTip(false);
      return;
    }
    loadSecurityLockPromptState().then((state) => {
      if (active) {
        setShowLockTip(!state.dismissed);
      }
    });
    return () => {
      active = false;
    };
  }, [securityReady, settings.lockEnabled, settings.hasCredential]);

  useEffect(() => {
    let active = true;
    loadAppPreferences().then((prefs) => {
      if (active) {
        setShowCalendarInvite(!prefs.importFromPhoneCalendar);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const installedPacks = useMemo(
    () => packs.filter((pack) => pack.kind === "content" && isInstalled(pack.id)).slice(0, 6),
    [packs, isInstalled]
  );

  const firstName = (profile.name || activeProfile.name || "").split(" ")[0];
  const todayLabel = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });

  function openPeekEntry(sourceKind: string, sourceId: string, packId?: string | null) {
    if (sourceKind === "nudge") {
      const draft = nudges.find((item) => item.id === sourceId);
      if (draft) {
        navigation.navigate("ItemDetails", { draft });
      }
      return;
    }
    if (sourceKind === "planner") {
      navigation.navigate("PackPlanner", { packId: packId ?? "ready4-study" });
      return;
    }
    if (sourceKind === "budget") {
      navigation.navigate("BudgetItem", { itemId: sourceId });
    }
  }

  async function showAppointmentsHere() {
    setCalendarBusy(true);
    try {
      await ensureCalendarPermission();
      const prefs = await loadAppPreferences();
      await saveAppPreferences({ ...prefs, importFromPhoneCalendar: true });
      const fetched = await fetchPhoneCalendarNudgeDrafts({ actor });
      if (fetched.ok) {
        const merged = mergePhoneCalendarDrafts(nudges, fetched.drafts);
        if (merged.added > 0 || merged.updated > 0) {
          replaceItems(merged.items);
        }
      }
      setShowCalendarInvite(false);
    } finally {
      setCalendarBusy(false);
    }
  }

  function openInstalledPack(packId: string) {
    if (getPlannerConfig(packId)) {
      navigation.navigate("PackPlanner", { packId });
      return;
    }
    navigation.navigate("ReadyPackPreview", { packId });
  }

  return (
    <Screen>
      <PageHeader
        title="Home"
        subtitle="Add something, or see what matters next."
        showBack={false}
      />
      <AppText variant="caption" style={styles.greeting}>
        {greetingForNow()}
        {firstName ? `, ${firstName}` : ""}
      </AppText>
      <AppText variant="muted" style={styles.dateLine}>
        {todayLabel}
      </AppText>

      {isSupporterOnly ? (
        <SoftCard style={styles.banner}>
          <SectionHeading
            title="Supporting others"
            info="You can open the people you support. Set up the app for yourself if you want your own nudges."
          />
          <SecondaryButton
            size="compact"
            onPress={() => {
              enableOwnNudgeWorld();
              navigation.navigate("Profile");
            }}
          >
            Set up for myself
          </SecondaryButton>
        </SoftCard>
      ) : null}

      {loadError ? (
        <SoftCard style={styles.card}>
          <AppText variant="heading">Couldn't load your nudges</AppText>
          <AppText variant="muted">
            Something went wrong reading what's saved on this phone. Try again in a moment. Your other
            screens should still work.
          </AppText>
          <SecondaryButton size="compact" onPress={clearLoadError}>
            Dismiss
          </SecondaryButton>
        </SoftCard>
      ) : null}

      <PrimaryButton onPress={() => navigation.navigate("Tabs", { screen: "Capture" })}>
        Add a nudge
      </PrimaryButton>

      <SoftCard style={styles.card}>
        <AppText variant="heading">Coming up</AppText>
        <AppText variant="muted">What matters next, then today and this week.</AppText>
        {horizonReady ? (
          homePeek.next ? (
            <HorizonEntryCard
              entry={homePeek.next}
              compact
              showLeaveBy
              onPress={() =>
                openPeekEntry(homePeek.next!.sourceKind, homePeek.next!.sourceId, homePeek.next!.packId)
              }
            />
          ) : (
            <AppText variant="muted">Nothing coming up next. Add a nudge whenever you like.</AppText>
          )
        ) : (
          <AppText variant="muted">Loading…</AppText>
        )}
        {horizonReady ? (
          <AppText variant="muted">
            {homePeek.todayCount === 0
              ? "Nothing dated for today yet."
              : `${homePeek.todayCount} thing${homePeek.todayCount === 1 ? "" : "s"} today`}
            {` · This week ${homePeek.weekCount}`}
          </AppText>
        ) : null}
        <SecondaryButton
          onPress={() => navigation.navigate("Tabs", { screen: "Today", params: { horizon: "week" } })}
        >
          See this week
        </SecondaryButton>
      </SoftCard>

      <RewardGlance />

      <WeeklyReviewCard showBankLink={false} />

      {showCalendarInvite ? (
        <SoftCard style={styles.card}>
          <AppText variant="heading">Phone calendar</AppText>
          <AppText variant="muted">Show my appointments here — holidays and similar noise are skipped.</AppText>
          <SecondaryButton size="compact" disabled={calendarBusy} onPress={() => void showAppointmentsHere()}>
            {calendarBusy ? "Checking…" : "Show my appointments here"}
          </SecondaryButton>
          <SecondaryButton size="compact" onPress={() => setShowCalendarInvite(false)}>
            Not now
          </SecondaryButton>
        </SoftCard>
      ) : null}

      {!isSupporterOnly && showLockTip ? (
        <SoftCard style={styles.banner}>
          <SectionHeading
            title="Protect your nudges"
            info="Keep a passcode on this phone and turn on app lock when you are ready."
          />
          <SecondaryButton size="compact" onPress={() => navigation.navigate("Settings")}>
            Turn on app lock
          </SecondaryButton>
          <SecondaryButton
            size="compact"
            onPress={() => {
              void dismissSecurityLockPrompt().then(() => setShowLockTip(false));
            }}
          >
            Not now
          </SecondaryButton>
        </SoftCard>
      ) : null}

      <SoftCard style={styles.card}>
        <View style={styles.headerRow}>
          <View>
            <AppText variant="heading">{READY_4_LABEL}</AppText>
            <AppText variant="caption">Optional packs. They add ideas and choices.</AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Browse ${READY_PACKS_SHOP_LABEL}`}
            onPress={() => navigation.navigate("ReadyPacks")}
            hitSlop={8}
          >
            <AppText style={styles.link}>{installedPacks.length ? "Browse" : "Explore"}</AppText>
          </Pressable>
        </View>
        {installedPacks.length ? (
          <View style={styles.packRow}>
            {installedPacks.map((pack) => (
              <Pressable
                key={pack.id}
                accessibilityRole="button"
                accessibilityLabel={
                  getPlannerConfig(pack.id) ? `Open ${pack.title} planner` : `Open ${pack.title}`
                }
                onPress={() => openInstalledPack(pack.id)}
                style={({ pressed }) => [styles.packChip, pressed && styles.pressed]}
              >
                <AppText variant="caption" style={styles.packLabel} numberOfLines={1}>
                  {pack.title}
                </AppText>
              </Pressable>
            ))}
          </View>
        ) : (
          <AppText variant="muted">
            Packs add optional ideas and choices. The app works without them.
          </AppText>
        )}
      </SoftCard>
    </Screen>
  );
}

const styles = StyleSheet.create({
  greeting: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: 0.3
  },
  dateLine: {
    marginBottom: spacing.sm
  },
  banner: {
    gap: spacing.sm,
    marginBottom: spacing.sm
  },
  card: {
    gap: spacing.sm,
    marginBottom: spacing.sm
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  link: {
    color: colors.link,
    fontWeight: "700"
  },
  packRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs
  },
  packChip: {
    maxWidth: "48%",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.borderLight
  },
  packLabel: {
    color: colors.primaryDark,
    fontWeight: "600"
  },
  pressed: {
    opacity: 0.88
  }
});
