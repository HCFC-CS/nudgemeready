import { useNavigation } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput } from "react-native";

import { PageHeader, PrimaryButton, SecondaryButton, SoftCard, VoiceCaptureButton } from "../components/NudgeComponents";
import { Screen } from "../components/Screen";
import { AppText } from "../components/Text";
import { useNudgeActor } from "../hooks/useNudgeActor";
import { useNudgeItems } from "../hooks/useNudgeItems";
import { useProfile } from "../hooks/useProfile";
import { useSpeechCaptureStatus } from "../hooks/useSpeechCapture";
import { announce } from "../services/announce";
import { buildCapturePreview } from "../services/capturePreview";
import { playConfirmHaptic } from "../services/confirmHaptic";
import { createItem } from "../services/nudgeItems";
import { colors, radii, spacing } from "../theme/theme";

export function FirstRunScreen() {
  const navigation = useNavigation<any>();
  const actor = useNudgeActor();
  const { saveItemAndWait } = useNudgeItems();
  const { completeFirstRun } = useProfile();
  const speechStatus = useSpeechCaptureStatus();
  const [composeText, setComposeText] = useState("");
  const [voiceNoteUrl, setVoiceNoteUrl] = useState<string | undefined>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const preview = useMemo(
    () => buildCapturePreview(composeText, [], { fillMissingWhen: false }),
    [composeText]
  );
  const voiceAvailable = speechStatus.isAvailable;

  function finishToHome() {
    completeFirstRun();
    navigation.reset({
      index: 0,
      routes: [{ name: "Tabs", params: { screen: "Home" } }]
    });
  }

  async function saveFirstNudge() {
    const text = composeText.trim();
    if (!text || busy) {
      setNotice(text ? "Still saving." : "Type or tell us one thing, or skip for now.");
      return;
    }
    const resolved = preview.resolved;
    const saved = createItem({
      title: preview.title || text,
      type: resolved.itemType,
      createdBy: actor,
      nudgeIntent: resolved.intent,
      sourcePackId: resolved.packId,
      dueDate: preview.whenIso ? resolved.suggestedFields.dueDate : undefined,
      startDate: preview.whenIso ? resolved.suggestedFields.startDate : undefined,
      reminderDate: preview.whenIso ? resolved.suggestedFields.reminderDate : undefined,
      repeatRule: resolved.suggestedFields.repeatRule,
      speakingReminderText: resolved.title,
      notes: resolved.suggestedFields.notes || text,
      voiceNoteUrl
    });
    setBusy(true);
    const ok = await saveItemAndWait(saved);
    setBusy(false);
    if (!ok) {
      setNotice("That could not be saved. Your words are still here.");
      announce("That could not be saved. Your words are still here.");
      return;
    }
    playConfirmHaptic();
    announce("Saved. Your first nudge is on the list.");
    finishToHome();
  }

  return (
    <Screen showTabMenu={false}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <PageHeader
          title="Your first nudge"
          subtitle="One thing you don’t want to forget. Packs and people can wait."
          showBack={false}
        />
        <SoftCard style={styles.card}>
          <AppText variant="heading">What would you like to remember?</AppText>
          {voiceAvailable ? (
            <VoiceCaptureButton
              idleLabel="Tell me"
              idleTone="secondary"
              layout="heroMic"
              placeholder="What would you like to remember?"
              onCaptured={(text, capturedVoiceUrl) => {
                setComposeText(text);
                setVoiceNoteUrl(capturedVoiceUrl);
                setNotice("");
              }}
            />
          ) : (
            <AppText variant="muted">Voice works on iPhone and iPad. On this device, type it instead.</AppText>
          )}
          <TextInput
            value={composeText}
            onChangeText={(value) => {
              setComposeText(value);
              setNotice("");
            }}
            placeholder="What would you like to remember?"
            placeholderTextColor={colors.mutedText}
            style={styles.input}
            multiline
            accessibilityLabel="What would you like to remember?"
          />
          {composeText.trim() && preview.whenIso ? (
            <AppText variant="muted">
              {preview.whenLabel}. Edit the words if that isn’t the time you meant.
            </AppText>
          ) : null}
          {notice ? <AppText variant="muted">{notice}</AppText> : null}
          <PrimaryButton disabled={busy} onPress={() => void saveFirstNudge()}>
            {busy ? "Saving…" : "Save"}
          </PrimaryButton>
          <SecondaryButton disabled={busy} onPress={finishToHome}>
            I’ll add something later
          </SecondaryButton>
        </SoftCard>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  card: {
    gap: spacing.md
  },
  input: {
    minHeight: 88,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.ivoryElevated,
    padding: spacing.md,
    color: colors.text,
    textAlignVertical: "top"
  }
});
