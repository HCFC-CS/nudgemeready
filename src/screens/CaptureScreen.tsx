import Ionicons from "@expo/vector-icons/Ionicons";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";

import { BackButton, PageHeader, PrimaryButton, SecondaryButton, SoftCard, VoiceCaptureButton } from "../components/NudgeComponents";
import { Screen } from "../components/Screen";
import { AppText } from "../components/Text";
import { useNudgeActor } from "../hooks/useNudgeActor";
import { useNudgeItems } from "../hooks/useNudgeItems";
import { useReadyPacks } from "../hooks/useReadyPacks";
import { NUDGE_INTENT_CATEGORIES } from "../services/coreNudgeActions";
import {
  actionsForIntent,
  resolveSomethingElse,
  type UnifiedNudgeAction
} from "../services/nudgeIntentCatalog";
import { announce } from "../services/announce";
import { buildCapturePreview, captureSavedCopy, resolveCaptureSave } from "../services/capturePreview";
import { playConfirmHaptic } from "../services/confirmHaptic";
import { siriFollowUpStillNeeded } from "../services/siriNudgeCapture";
import { createItem } from "../services/nudgeItems";
import { loadAppPreferences } from "../services/appPreferencesStorage";
import { hasNotificationPermission } from "../services/notifications";
import {
  acceptCaptureSave,
  applyDefaultWhen,
  formatNudgeWhen,
  isBareRemindMe,
  planCaptureFinish
} from "../services/quickCapture";
import {
  enableGentleNudges,
  markGentleNudgeAskOffered,
  shouldOfferGentleNudgeAsk
} from "../services/notificationAsk";
import { resyncTimedNudges } from "../services/speakingReminders";
import { colors, radii, spacing } from "../theme/theme";
import type { NudgeIntent } from "../types/nudgeIntents";
import type { NudgeItem } from "../types/nudge";
import type { TabParamList } from "../types/navigation";

type Step = "home" | "intent" | "compose" | "confirm";

export function CaptureScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<TabParamList, "Capture">>();
  const [siriAsk, setSiriAsk] = useState<string | null>(null);
  const actor = useNudgeActor();
  const { saveItemAndWait, items, loadError } = useNudgeItems();
  const { packs, isInstalled } = useReadyPacks();
  const [step, setStep] = useState<Step>("home");
  const [activeIntent, setActiveIntent] = useState<NudgeIntent | null>(null);
  const [composeText, setComposeText] = useState("");
  const [voiceNoteUrl, setVoiceNoteUrl] = useState<string | undefined>();
  const [previewTitle, setPreviewTitle] = useState("");
  const [frozenPreview, setFrozenPreview] = useState<ReturnType<typeof buildCapturePreview> | null>(null);
  const savingRef = useRef(false);

  const installedPackIds = useMemo(
    () => packs.filter((pack) => pack.kind === "content" && isInstalled(pack.id)).map((pack) => pack.id),
    [packs, isInstalled]
  );

  const actions = useMemo(() => {
    if (!activeIntent) {
      return { core: [] as UnifiedNudgeAction[], pack: [] as UnifiedNudgeAction[] };
    }
    return actionsForIntent(activeIntent, installedPackIds);
  }, [activeIntent, installedPackIds]);

  const category = NUDGE_INTENT_CATEGORIES.find((entry) => entry.intent === activeIntent);

  useEffect(() => {
    const draft = route.params?.draft?.trim();
    const ask = route.params?.ask?.trim();
    if (!draft || !ask) {
      return;
    }
    setComposeText(draft);
    setSiriAsk(ask);
    setStep("compose");
  }, [route.params?.ask, route.params?.draft]);

  function openIntent(intent: NudgeIntent) {
    setActiveIntent(intent);
    setStep("intent");
  }

  function clearCaptureDraft() {
    savingRef.current = false;
    setStep("home");
    setActiveIntent(null);
    setComposeText("");
    setVoiceNoteUrl(undefined);
    setPreviewTitle("");
    setFrozenPreview(null);
  }

  function goHome() {
    setStep("home");
    setActiveIntent(null);
    setFrozenPreview(null);
  }

  function goToNudges() {
    navigation.navigate("Tabs", { screen: "Today", params: { horizon: "today" } });
  }

  async function offerAfterSave(item: NudgeItem) {
    const whenIso = item.reminderDate ?? item.startDate ?? item.dueDate;
    const when = formatNudgeWhen(whenIso);
    const prefs = await loadAppPreferences();
    let granted = false;
    if (prefs.pushNotifications) {
      try {
        granted = await hasNotificationPermission();
      } catch {
        granted = false;
      }
    }
    const copy = captureSavedCopy({
      title: item.title,
      whenLabel: when,
      whenIso,
      pushEnabled: prefs.pushNotifications,
      permissionGranted: granted
    });
    const ask = !copy.canPromise && (await shouldOfferGentleNudgeAsk());
    const body = ask
      ? `${copy.body} Would you like a quiet reminder on this phone when it’s time?`
      : copy.body;
    const change = {
      text: "Change",
      onPress: () => navigation.navigate("ItemDetails", { draft: item })
    };
    if (!ask) {
      Alert.alert("Saved", body, [change, { text: "OK" }]);
      return;
    }
    Alert.alert(
      "Saved",
      body,
      [
        change,
        {
          text: "Not now",
          style: "cancel",
          onPress: () => void markGentleNudgeAskOffered()
        },
        {
          text: "Yes, remind me",
          onPress: () => {
            void (async () => {
              const ok = await enableGentleNudges();
              if (ok) {
                await resyncTimedNudges(items.concat(item));
              }
            })();
          }
        }
      ]
    );
  }

  async function finishDraft(draft: NudgeItem, promptTitle?: string) {
    const plan = planCaptureFinish(draft.title, promptTitle);
    if (plan === "stay") {
      return;
    }
    if (plan === "details") {
      navigation.navigate("ItemDetails", { draft });
      return;
    }
    const claim = acceptCaptureSave(savingRef.current);
    savingRef.current = claim.inFlight;
    if (!claim.accepted) {
      return;
    }
    const saved = await saveItemAndWait(draft);
    savingRef.current = false;
    if (!saved) {
      announce("That could not be saved. Your words are still here.");
      return;
    }
    playConfirmHaptic();
    announce(`Saved. ${draft.title} is on your list.`);
    clearCaptureDraft();
    goToNudges();
    void offerAfterSave(draft);
  }

  function handleAction(action: UnifiedNudgeAction) {
    if (action.kind === "route" || action.kind === "crew") {
      if (action.route === "Focus") {
        navigation.navigate("Tabs", { screen: "Focus" });
        return;
      }
      navigation.navigate(action.route ?? "Help");
      return;
    }

    const fields = applyDefaultWhen(
      {
        notes: action.notes,
        repeatRule: action.repeatRule
      },
      action.itemType ?? "task"
    );
    const draft = createItem({
      title: (action.defaultTitle ?? "").trim(),
      type: action.itemType ?? "task",
      createdBy: actor,
      nudgeIntent: action.intent,
      sourcePackId: action.packId,
      sourceTemplateId: action.templateId,
      notes: action.notes,
      repeatRule: action.repeatRule,
      dueDate: fields.dueDate,
      startDate: fields.startDate,
      reminderDate: fields.reminderDate,
      speakingReminderText: (action.defaultTitle ?? "").trim() || undefined,
      listItems: action.listItems?.map((title, index) => ({
        id: `wellbeing-${index}`,
        title,
        status: "open" as const
      }))
    });
    void finishDraft(draft, action.defaultTitle);
  }

  function draftFromText(rawText: string, capturedVoiceUrl?: string) {
    const text = rawText.trim();
    const preview = buildCapturePreview(text, installedPackIds, { fillMissingWhen: false });
    const resolved = resolveCaptureSave(text, preview.title || text, installedPackIds);
    return createItem({
      title: resolved.title,
      type: resolved.itemType,
      createdBy: actor,
      nudgeIntent: resolved.intent,
      sourcePackId: resolved.packId,
      dueDate: preview.whenIso ? resolved.suggestedFields.dueDate : undefined,
      startDate: preview.whenIso ? resolved.suggestedFields.startDate : undefined,
      reminderDate: preview.whenIso ? resolved.suggestedFields.reminderDate : undefined,
      repeatRule: resolved.suggestedFields.repeatRule,
      contactName: resolved.suggestedFields.contactName,
      speakingReminderText: resolved.title,
      notes: resolved.suggestedFields.notes || text,
      voiceNoteUrl: capturedVoiceUrl || voiceNoteUrl || undefined,
      listItems: resolved.suggestedFields.listItems?.map((title, index) => ({
        id: `list-${index}`,
        title,
        status: "open" as const
      }))
    });
  }

  const quickPreview = useMemo(
    () => (composeText.trim() ? buildCapturePreview(composeText, installedPackIds, { fillMissingWhen: false }) : null),
    [composeText, installedPackIds]
  );

  function createFromSomethingElse(rawText: string, capturedVoiceUrl?: string) {
    const text = rawText.trim();
    if (!text) {
      return;
    }
    const resolved = resolveSomethingElse(text, installedPackIds);
    const draft = createItem({
      title: resolved.title,
      type: resolved.itemType,
      createdBy: actor,
      nudgeIntent: resolved.intent,
      sourcePackId: resolved.packId,
      dueDate: resolved.suggestedFields.dueDate,
      startDate: resolved.suggestedFields.startDate,
      reminderDate: resolved.suggestedFields.reminderDate,
      repeatRule: resolved.suggestedFields.repeatRule,
      contactName: resolved.suggestedFields.contactName,
      speakingReminderText: resolved.title,
      notes: resolved.suggestedFields.notes || text,
      voiceNoteUrl: capturedVoiceUrl || voiceNoteUrl || undefined,
      listItems: resolved.suggestedFields.listItems?.map((title, index) => ({
        id: `list-${index}`,
        title,
        status: "open" as const
      }))
    });
    void finishDraft(draft);
  }

  async function saveTyped() {
    const text = composeText.trim();
    if (!text || isBareRemindMe(text)) {
      return;
    }
    await finishDraft(draftFromText(text, voiceNoteUrl));
  }

  function openConfirm(rawText: string, capturedVoiceUrl?: string) {
    const text = rawText.trim();
    if (!text) {
      return;
    }
    if (isBareRemindMe(text)) {
      setComposeText(text);
      setFrozenPreview(null);
      setStep("compose");
      return;
    }
    const preview = buildCapturePreview(text, installedPackIds);
    if (isBareRemindMe(preview.title)) {
      setComposeText(text);
      setFrozenPreview(null);
      setStep("compose");
      return;
    }
    setComposeText(text);
    setPreviewTitle(preview.title);
    setFrozenPreview(preview);
    setVoiceNoteUrl(capturedVoiceUrl);
    setStep("confirm");
  }

  function saveConfirmed() {
    if (!frozenPreview || isBareRemindMe(previewTitle) || isBareRemindMe(composeText)) {
      return;
    }
    const resolved = {
      ...frozenPreview.resolved,
      title: previewTitle.trim() || frozenPreview.title
    };
    const draft = createItem({
      title: resolved.title,
      type: resolved.itemType,
      createdBy: actor,
      nudgeIntent: resolved.intent,
      sourcePackId: resolved.packId,
      dueDate: resolved.suggestedFields.dueDate,
      startDate: resolved.suggestedFields.startDate,
      reminderDate: resolved.suggestedFields.reminderDate,
      repeatRule: resolved.suggestedFields.repeatRule,
      contactName: resolved.suggestedFields.contactName,
      speakingReminderText: resolved.title,
      notes: resolved.suggestedFields.notes || composeText,
      voiceNoteUrl,
      listItems: resolved.suggestedFields.listItems?.map((title, index) => ({
        id: `list-${index}`,
        title,
        status: "open" as const
      }))
    });
    void finishDraft(draft);
  }

  if (step === "compose") {
    return (
      <Screen>
        <BackButton onPress={goHome} />
        <PageHeader title="Type it" subtitle="What's on your mind?" showBack={false} />
        <SoftCard style={styles.card}>
          {siriAsk ? <AppText variant="heading">{siriAsk}</AppText> : null}
          <TextInput
            style={styles.input}
            value={composeText}
            onChangeText={setComposeText}
            placeholder="e.g. Call the dentist tomorrow morning"
            placeholderTextColor={colors.mutedText}
            multiline
            autoFocus
          />
          <PrimaryButton
            disabled={!composeText.trim() || (siriAsk ? siriFollowUpStillNeeded(siriAsk, composeText) : false)}
            onPress={() => openConfirm(composeText)}
          >
            Continue
          </PrimaryButton>
          <AppText variant="caption" style={styles.hint}>
            If you say when, we’ll show it before saving. You can add details after.
          </AppText>
        </SoftCard>
      </Screen>
    );
  }

  if (step === "confirm" && frozenPreview) {
    const preview = frozenPreview;
    return (
      <Screen>
        <BackButton onPress={() => setStep("compose")} />
        <PageHeader title="Save this?" subtitle="Check it, then save or add details." showBack={false} />
        <SoftCard style={styles.card}>
          <TextInput
            style={styles.input}
            value={previewTitle}
            onChangeText={setPreviewTitle}
            placeholder="Title"
            placeholderTextColor={colors.mutedText}
            multiline
          />
          <AppText variant="heading">{preview.whenLabel}</AppText>
          <AppText variant="muted">
            {preview.needsWhenClarification
              ? "That time has already passed. Save it as you said it, or edit the words and try again."
              : preview.inferredWhen
                ? "We’ll use this time unless you add details. Nothing else was guessed."
                : preview.classified.extractedTime
                  ? "Time taken from what you said."
                  : "Date taken from what you said."}
          </AppText>
          {preview.packId ? (
            <AppText variant="caption" style={styles.hint}>
              Tagged with your Ready4 pack
            </AppText>
          ) : null}
          <PrimaryButton disabled={!previewTitle.trim()} onPress={saveConfirmed}>
            Save
          </PrimaryButton>
          <SecondaryButton
            onPress={() => {
              const resolved = frozenPreview
                ? { ...frozenPreview.resolved, title: previewTitle.trim() || frozenPreview.title }
                : resolveCaptureSave(composeText, previewTitle, installedPackIds);
              const fields = resolved.suggestedFields;
              const draft = createItem({
                title: resolved.title,
                type: resolved.itemType,
                createdBy: actor,
                nudgeIntent: resolved.intent,
                sourcePackId: resolved.packId,
                dueDate: fields.dueDate,
                startDate: fields.startDate,
                reminderDate: fields.reminderDate,
                repeatRule: fields.repeatRule,
                contactName: fields.contactName,
                speakingReminderText: resolved.title,
                notes: fields.notes || composeText,
                voiceNoteUrl
              });
              navigation.navigate("ItemDetails", { draft });
            }}
          >
            Add details
          </SecondaryButton>
          <SecondaryButton
            onPress={() => {
              setFrozenPreview(null);
              setStep("home");
            }}
          >
            Edit the words
          </SecondaryButton>
        </SoftCard>
      </Screen>
    );
  }

  if (step === "intent" && activeIntent && category) {
    return (
      <Screen>
        <BackButton onPress={goHome} />
        <PageHeader title={category.title} subtitle={category.subtitle} showBack={false} />
        <AppText variant="caption" style={styles.sectionLabel}>
          Everyday
        </AppText>
        <View style={styles.actionList}>
          {actions.core.map((action) => (
            <ActionRow key={action.id} label={action.label} onPress={() => handleAction(action)} />
          ))}
        </View>
        {actions.pack.length ? (
          <>
            <AppText variant="caption" style={styles.sectionLabel}>
              From your Ready4 packs
            </AppText>
            <View style={styles.actionList}>
              {actions.pack.map((action) => (
                <ActionRow
                  key={action.id}
                  label={action.label}
                  badge="Ready4"
                  onPress={() => handleAction(action)}
                />
              ))}
            </View>
          </>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        title="Add"
        subtitle="What would you like to remember?"
        showBack={false}
        helpText="Type or speak first. The paths below are optional. Everyday choices work with no pack installed. Ready4 packs add extra choices only after you install them."
      />
      <SoftCard style={styles.card}>
        <TextInput
          style={styles.input}
          value={composeText}
          onChangeText={setComposeText}
          placeholder="What would you like to remember?"
          placeholderTextColor={colors.mutedText}
          multiline
          accessibilityLabel="What would you like to remember?"
        />
        <VoiceCaptureButton
          idleLabel="Tell me"
          idleTone="primary"
          layout="heroMic"
          placeholder="What would you like to remember?"
          onCaptured={(text, capturedVoiceUrl) => {
            setComposeText(text);
            setVoiceNoteUrl(capturedVoiceUrl);
          }}
        />
        {quickPreview?.whenIso ? (
          <AppText variant="muted">
            {quickPreview.needsWhenClarification
              ? `${quickPreview.whenLabel}. That time has already passed. Edit the words if that isn’t what you meant.`
              : `${quickPreview.whenLabel}. Edit the words if that isn’t the time you meant.`}
          </AppText>
        ) : composeText.trim() ? (
          <AppText variant="muted">No date yet. You can save it like this, or add a time in the words.</AppText>
        ) : null}
        {loadError ? <AppText variant="muted">{loadError}</AppText> : null}
        <PrimaryButton
          disabled={!composeText.trim() || isBareRemindMe(composeText)}
          onPress={() => void saveTyped()}
        >
          Save
        </PrimaryButton>
        <SecondaryButton
          disabled={!composeText.trim()}
          onPress={() => {
            const text = composeText.trim();
            if (!text) {
              return;
            }
            navigation.navigate("ItemDetails", { draft: draftFromText(text, voiceNoteUrl) });
          }}
        >
          Add details
        </SecondaryButton>
      </SoftCard>
      <AppText variant="caption" style={styles.sectionLabel}>
        Or pick a path — you don’t have to
      </AppText>
      <View style={styles.categoryList}>
        {NUDGE_INTENT_CATEGORIES.map((entry) => (
          <Pressable
            key={entry.intent}
            accessibilityRole="button"
            accessibilityLabel={`${entry.title}. ${entry.subtitle}`}
            onPress={() => openIntent(entry.intent)}
            style={({ pressed }) => [styles.categoryRow, pressed && styles.pressed]}
          >
            <View style={styles.categoryIcon}>
              <Ionicons name={entry.icon} size={22} color={colors.primaryDark} />
            </View>
            <View style={styles.categoryCopy}>
              <AppText style={styles.categoryTitle}>{entry.title}</AppText>
              <AppText variant="caption" style={styles.categorySubtitle}>
                {entry.subtitle}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedText} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

function ActionRow({
  label,
  badge,
  onPress
}: {
  label: string;
  badge?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
    >
      <AppText style={styles.actionLabel}>{label}</AppText>
      {badge ? (
        <AppText variant="caption" style={styles.badge}>
          {badge}
        </AppText>
      ) : null}
      <Ionicons name="add-circle-outline" size={20} color={colors.primaryDark} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  prompt: {
    color: colors.text,
    marginBottom: spacing.sm
  },
  categoryList: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.md
  },
  categoryRow: {
    minHeight: 72,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  categoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center"
  },
  categoryCopy: {
    flex: 1,
    gap: 2
  },
  categoryTitle: {
    fontWeight: "700",
    color: colors.primaryDark
  },
  categorySubtitle: {
    color: colors.mutedText
  },
  sectionLabel: {
    color: colors.mutedText,
    fontWeight: "700",
    marginBottom: spacing.xs,
    marginTop: spacing.sm
  },
  actionList: {
    gap: spacing.xs
  },
  actionRow: {
    minHeight: 52,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.ivoryElevated,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  actionLabel: {
    flex: 1,
    color: colors.text,
    fontWeight: "600"
  },
  badge: {
    color: colors.text,
    fontWeight: "700"
  },
  card: {
    gap: spacing.sm
  },
  input: {
    minHeight: 96,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.card,
    padding: spacing.md,
    fontSize: 16,
    color: colors.text,
    textAlignVertical: "top"
  },
  hint: {
    color: colors.mutedText
  },
  pressed: {
    opacity: 0.9
  }
});
