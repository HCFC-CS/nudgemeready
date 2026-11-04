import { useCallback, useEffect, useId, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { Pressable, StyleSheet, TextInput, Vibration, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { type MockContact } from "../data/mockData";
import { useOptionalItemEdit } from "../hooks/useItemEdit";
import { useSpeechCapture } from "../hooks/useSpeechCapture";
import { useOptionalVoiceCaptureSettings } from "../hooks/useVoiceCaptureSettings";
import {
  applyFavoriteFlags,
  getFavoriteContacts,
  loadDeviceContacts,
  mergeContactSuggestions,
  openContactCall,
  openContactEmail,
  openContactMaps,
  type DeviceContact
} from "../services/deviceContacts";
import { contactFavoriteKey, toggleFavoriteContactKey } from "../services/favoriteContactsStorage";
import { isFieldEditable, isMutationDisabled } from "../services/itemPermissions";
import { speakListeningHint, speakToggleAccessibilityLabel } from "../services/speechCapture";
import { speechAvailability, speechUnavailableCopy } from "../services/speechRecognition";
import { releasePlaybackForMicrophone } from "../services/textToSpeech";
import { colors, radii, shadows, spacing } from "../theme/theme";
import { Button } from "./Button";
import { Card } from "./Card";
import { ContactSuggestionRow } from "./ContactSuggestionRow";
import { HelpTip } from "./HelpTip";
import { ItemEditBanner } from "./ItemEditBanner";
import { HeroSurface, SearchBar } from "./ModernUI";
import { AppText } from "./Text";
import { VoiceFieldActions } from "./VoiceFieldActions";

export function BackButton({ onPress }: { onPress?: () => void }) {
  const navigation = useNavigation();

  if (!navigation.canGoBack() && !onPress) {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress ?? (() => navigation.goBack())}
      style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
    >
      <AppText variant="small" style={styles.backLabel}>
        Back
      </AppText>
    </Pressable>
  );
}

export function PageHeader({
  title,
  subtitle,
  showBack = true,
  helpText,
  helpTitle
}: {
  title: string;
  /** Informational copy — shown via the “i” tip, not as body text. */
  subtitle?: string;
  showBack?: boolean;
  /** Optional extra information behind the “i” tip. */
  helpText?: string;
  helpTitle?: string;
}) {
  const navigation = useNavigation();
  const canShowBack = showBack && navigation.canGoBack();
  const infoText = [helpText?.trim(), subtitle?.trim()].filter(Boolean).join("\n\n");

  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        {canShowBack ? <BackButton /> : null}
        <View style={styles.headerTitleRow}>
          <AppText variant="title" style={styles.headerTitle}>
            {title}
          </AppText>
          {infoText ? <HelpTip title={helpTitle ?? title} text={infoText} /> : null}
        </View>
      </View>
    </View>
  );
}

/** Heading + optional “i” information tip for SoftCard sections. */
export function SectionHeading({ title, info }: { title: string; info?: string }) {
  return (
    <View style={styles.sectionHeadingRow}>
      <AppText variant="heading" style={styles.sectionHeadingTitle}>
        {title}
      </AppText>
      {info ? <HelpTip title={title} text={info} size={36} /> : null}
    </View>
  );
}

export function PageHeaderWithEdit({
  title,
  subtitle,
  showBack = true
}: {
  title: string;
  subtitle?: string;
  showBack?: boolean;
}) {
  const navigation = useNavigation();
  const canShowBack = showBack && navigation.canGoBack();

  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        {canShowBack ? <BackButton /> : null}
        <View style={styles.headerTitleRow}>
          <AppText variant="title" style={styles.headerTitle}>
            {title}
          </AppText>
          {subtitle ? <HelpTip title={title} text={subtitle} /> : null}
        </View>
      </View>
      <ItemEditBanner />
    </View>
  );
}

export function SoftCard({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <Card style={[styles.softCard, style]}>{children}</Card>;
}

export function PrimaryButton(
  props: PropsWithChildren<Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; size?: "default" | "compact" }>
) {
  const edit = useOptionalItemEdit();
  const disabled = isMutationDisabled(props.disabled, edit?.editable);
  return <Button {...props} tone="primary" disabled={disabled} />;
}

export function SecondaryButton(
  props: PropsWithChildren<Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; size?: "default" | "compact" }>
) {
  const edit = useOptionalItemEdit();
  const disabled = isMutationDisabled(props.disabled, edit?.editable);
  return <Button {...props} tone="quiet" disabled={disabled} />;
}

export function CategoryChip({
  label,
  selected,
  onPress,
  disabled
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const edit = useOptionalItemEdit();
  const isDisabled = isMutationDisabled(disabled, edit?.editable);

  return (
    <Button tone={selected ? "primary" : "quiet"} style={styles.chip} onPress={onPress} disabled={isDisabled || !onPress}>
      {label}
    </Button>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.emptyState}>
      <AppText variant="heading">{title}</AppText>
      <AppText variant="muted">{message}</AppText>
    </View>
  );
}

export function ReminderPicker({ selected, onSelect }: { selected?: string; onSelect?: (value: string) => void }) {
  const options = ["10 mins before", "1 hour before", "1 day before", "1 week before"];
  return (
    <View style={styles.picker}>
      <AppText variant="small">Reminder</AppText>
      <View style={styles.chipRow}>
        {options.map((option) => (
          <CategoryChip key={option} label={option} selected={selected === option} onPress={() => onSelect?.(option)} />
        ))}
      </View>
    </View>
  );
}

export function ContactLink({
  searchHint,
  selectedContact,
  onSelect,
  onRemove
}: {
  searchHint?: string;
  selectedContact?: MockContact;
  onSelect: (contact: MockContact) => void;
  onRemove: () => void;
}) {
  const [search, setSearch] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [deviceContacts, setDeviceContacts] = useState<DeviceContact[]>([]);
  const [favorites, setFavorites] = useState<DeviceContact[]>([]);
  const [contactsReady, setContactsReady] = useState(false);
  const [contactsMessage, setContactsMessage] = useState("");

  async function refreshContacts() {
    const result = await loadDeviceContacts();
    setDeviceContacts(result.contacts);
    setFavorites(result.favorites);
    setContactsMessage(result.message ?? "");
    setContactsReady(true);
  }

  useEffect(() => {
    let active = true;
    void loadDeviceContacts().then((result) => {
      if (!active) return;
      setDeviceContacts(result.contacts);
      setFavorites(result.favorites);
      setContactsMessage(result.message ?? "");
      setContactsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const query = search.trim();
  const suggestions = useMemo(
    () => (query ? mergeContactSuggestions(query, deviceContacts, true).slice(0, 8) : []),
    [deviceContacts, query]
  );

  async function handleToggleFavorite(contact: DeviceContact) {
    const keys = await toggleFavoriteContactKey(contactFavoriteKey(contact));
    const nextContacts = applyFavoriteFlags(deviceContacts, keys);
    setDeviceContacts(nextContacts);
    setFavorites(getFavoriteContacts(nextContacts, keys));
  }

  return (
    <View style={styles.contactLink}>
      <View style={styles.contactSearchRow}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={searchHint ? `Type to find “${searchHint}”…` : "Start typing a name…"}
          placeholderTextColor={colors.mutedText}
          autoCorrect={false}
          autoCapitalize="words"
          style={[styles.input, styles.contactSearchInput]}
        />
        <VoiceFieldActions value={search} onChangeText={setSearch} size={28} />
      </View>
      {selectedContact ? (
        <SoftCard>
          <AppText variant="heading">{selectedContact.name}</AppText>
          <AppText variant="muted">{selectedContact.role}</AppText>
          {selectedContact.phone ? <AppText>{selectedContact.phone}</AppText> : null}
          {selectedContact.email ? <AppText>{selectedContact.email}</AppText> : null}
          {selectedContact.address ? <AppText variant="muted">{selectedContact.address}</AppText> : null}
          <View style={styles.contactActions}>
            {selectedContact.phone ? (
              <SecondaryButton
                onPress={() => {
                  void openContactCall(selectedContact.phone);
                  setActionNotice(`Calling ${selectedContact.phone}`);
                }}
              >
                Call
              </SecondaryButton>
            ) : null}
            {selectedContact.email ? (
              <SecondaryButton
                onPress={() => {
                  void openContactEmail(selectedContact.email);
                  setActionNotice(`Emailing ${selectedContact.email}`);
                }}
              >
                Email
              </SecondaryButton>
            ) : null}
            {selectedContact.address ? (
              <SecondaryButton
                onPress={() => {
                  void openContactMaps(selectedContact.address);
                  setActionNotice(`Opening map for ${selectedContact.address}`);
                }}
              >
                Directions
              </SecondaryButton>
            ) : null}
            <SecondaryButton onPress={onRemove}>Remove contact</SecondaryButton>
          </View>
          {actionNotice ? <AppText variant="small">{actionNotice}</AppText> : null}
        </SoftCard>
      ) : (
        <View style={styles.contactSuggestions}>
          {!contactsReady ? (
            <AppText variant="muted">Loading phone contacts…</AppText>
          ) : !query ? (
            <>
              {favorites.length ? (
                <>
                  <AppText variant="section">Favorites</AppText>
                  {favorites.map((contact) => (
                    <ContactSuggestionRow
                      key={contact.id}
                      contact={contact}
                      onSelect={() => onSelect(contact)}
                      onToggleFavorite={() => void handleToggleFavorite(contact)}
                      isFavorite
                    />
                  ))}
                </>
              ) : (
                <AppText variant="muted">
                  Start typing to search, or tap the star on a contact to pin favorites here.
                </AppText>
              )}
            </>
          ) : suggestions.length ? (
            suggestions.map((contact) => (
              <ContactSuggestionRow
                key={contact.id}
                contact={contact}
                onSelect={() => onSelect(contact)}
                onToggleFavorite={() => void handleToggleFavorite(contact)}
                isFavorite={Boolean(contact.appFavorite || contact.deviceFavorite)}
              />
            ))
          ) : (
            <AppText variant="muted">
              {contactsMessage.includes("Allow") || contactsMessage.includes("turned off")
                ? contactsMessage
                : "No matching contacts."}
            </AppText>
          )}
          <SecondaryButton onPress={() => void refreshContacts()}>Refresh phone contacts</SecondaryButton>
        </View>
      )}
    </View>
  );
}

export function VoiceCaptureButton({
  onCaptured,
  placeholder = "What do you want to add?",
  idleLabel = "Tap to speak",
  idleTone = "secondary",
  compact = false,
  layout = "card",
  captureId
}: {
  onCaptured?: (text: string, voiceNoteUrl: string) => void;
  placeholder?: string;
  idleLabel?: string;
  idleTone?: "primary" | "secondary";
  compact?: boolean;
  layout?: "card" | "heroMic";
  captureId?: string;
}) {
  const [fallbackInput, setFallbackInput] = useState("");
  const [fallbackListening, setFallbackListening] = useState(false);
  const generatedId = useId();
  const speech = useSpeechCapture(captureId ?? `voice-capture:${generatedId}`);
  const voiceSettings = useOptionalVoiceCaptureSettings();
  const edit = useOptionalItemEdit();
  const isEditable = edit?.editable ?? true;
  const voiceEnabled = voiceSettings?.enabled ?? true;
  const availability = speechAvailability(voiceEnabled);
  const useSpeech = availability === "ready";
  const unavailableCopy = speechUnavailableCopy(availability);
  const isListening = useSpeech ? speech.isListening || speech.isEngaged : fallbackListening;
  const liveText = useSpeech ? speech.transcript : fallbackInput;
  const mountedRef = useRef(true);
  const editableRef = useRef(isEditable);
  editableRef.current = isEditable;
  const resetRef = useRef(speech.reset);
  resetRef.current = speech.reset;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      resetRef.current();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        resetRef.current();
      };
    }, [])
  );

  useEffect(() => {
    if (!voiceEnabled || !isEditable) {
      resetRef.current();
    }
  }, [voiceEnabled, isEditable]);

  async function startListening() {
    if (!mountedRef.current || !editableRef.current || speech.isBusyElsewhere) {
      return;
    }
    await releasePlaybackForMicrophone();
    if (!mountedRef.current || !editableRef.current) {
      return;
    }
    if (useSpeech) {
      const started = await speech.start();
      if (!mountedRef.current || !editableRef.current) {
        resetRef.current();
        return;
      }
      if (started) {
        Vibration.vibrate(100);
      }
      return;
    }
    setFallbackInput("");
    setFallbackListening(true);
    Vibration.vibrate(100);
  }

  function toggleSpeak() {
    if (useSpeech && speech.isEngaged && !speech.isListening) {
      return;
    }
    if (isListening) {
      void captureText();
      return;
    }
    void startListening();
  }

  async function captureText() {
    if (useSpeech) {
      const { capturedText, voiceNoteUrl } = await speech.finish();
      if (!mountedRef.current || !editableRef.current || !capturedText) {
        return;
      }
      onCaptured?.(capturedText, voiceNoteUrl);
      Vibration.vibrate(160);
      return;
    }

    const capturedText = fallbackInput.trim();
    if (!capturedText) {
      return;
    }
    onCaptured?.(capturedText, "");
    setFallbackInput("");
    setFallbackListening(false);
    Vibration.vibrate(160);
  }

  function resetVoice() {
    if (useSpeech) {
      speech.reset();
      return;
    }
    setFallbackInput("");
    setFallbackListening(false);
  }

  const listeningCopy = speakListeningHint(useSpeech);
  const speakLabel = speakToggleAccessibilityLabel(isListening, idleLabel || "Tap to speak");

  if (compact) {
    return (
      <View style={styles.compactVoice}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={useSpeech ? speakLabel : unavailableCopy}
          accessibilityState={{ disabled: !isEditable || speech.isBusyElsewhere, busy: isListening }}
          onPress={toggleSpeak}
          disabled={!isEditable}
          style={({ pressed }) => [
            styles.compactMic,
            isListening && styles.voiceIconActive,
            speech.isBusyElsewhere && styles.compactMicMuted,
            pressed && styles.compactMicPressed
          ]}
        >
          <Ionicons
            name="mic"
            size={22}
            color={isListening ? colors.onPrimary : colors.primaryDark}
          />
        </Pressable>
        {isListening ? (
          <TextInput
            value={liveText}
            onChangeText={useSpeech ? undefined : setFallbackInput}
            placeholder={placeholder}
            placeholderTextColor={colors.mutedText}
            style={styles.compactInput}
            autoFocus={!useSpeech}
            editable={!useSpeech}
            onSubmitEditing={() => void captureText()}
          />
        ) : null}
        {speech.error ? (
          <AppText variant="caption" style={styles.voiceError}>{speech.error}</AppText>
        ) : null}
      </View>
    );
  }

  if (layout === "heroMic") {
    if (!useSpeech) {
      return (
        <View style={styles.heroMicWrap}>
          <AppText variant="heading" style={styles.heroMicLabel}>
            Type it instead
          </AppText>
          <AppText variant="muted" style={styles.heroMicHint}>
            {unavailableCopy}
          </AppText>
          <TextInput
            value={fallbackInput}
            onChangeText={setFallbackInput}
            placeholder={placeholder}
            placeholderTextColor={colors.mutedText}
            style={styles.input}
            accessibilityLabel="Type instead of speaking"
          />
          <Button
            tone={idleTone}
            onPress={() => {
              const capturedText = fallbackInput.trim();
              if (!capturedText || !isEditable) {
                return;
              }
              onCaptured?.(capturedText, "");
              setFallbackInput("");
            }}
            disabled={!isEditable}
          >
            Use this text
          </Button>
        </View>
      );
    }
    return (
      <View style={styles.heroMicWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={speakLabel}
          accessibilityState={{ disabled: !isEditable || speech.isBusyElsewhere, busy: isListening }}
          onPress={toggleSpeak}
          disabled={!isEditable}
          style={({ pressed }) => [
            styles.heroMicButton,
            isListening && styles.heroMicListening,
            speech.isBusyElsewhere && styles.compactMicMuted,
            pressed && styles.compactMicPressed
          ]}
        >
          {isListening ? (
            <>
              <View style={[styles.heroRing, styles.heroRingOuter]} />
              <View style={[styles.heroRing, styles.heroRingMid]} />
            </>
          ) : null}
          <Ionicons name="mic" size={40} color={colors.primaryDark} />
        </Pressable>
        <AppText variant="heading" style={styles.heroMicLabel}>
          {isListening ? liveText || "Listening…" : idleLabel}
        </AppText>
        {isListening ? (
          <AppText variant="caption" style={styles.heroMicHint}>
            Tap again to capture
          </AppText>
        ) : null}
        {isListening ? (
          <>
            <TextInput
              value={liveText}
              onChangeText={useSpeech ? undefined : setFallbackInput}
              placeholder={placeholder}
              placeholderTextColor={colors.mutedText}
              style={styles.input}
              autoFocus={!useSpeech}
              editable={!useSpeech}
            />
            <Button tone="quiet" onPress={resetVoice}>
              Cancel
            </Button>
          </>
        ) : null}
        {speech.error ? <AppText variant="caption" style={styles.voiceError}>{speech.error}</AppText> : null}
      </View>
    );
  }

  return (
    <HeroSurface>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={speakLabel}
          accessibilityState={{ disabled: !isEditable || speech.isBusyElsewhere, busy: isListening }}
        onPress={toggleSpeak}
        disabled={!isEditable}
        style={styles.voiceHero}
      >
        <View style={[styles.voiceIcon, isListening && styles.voiceIconActive, speech.isBusyElsewhere && styles.compactMicMuted]}>
          <Ionicons
            name="mic"
            size={28}
            color={isListening ? "#FFFFFF" : colors.primaryDark}
          />
        </View>
        <View style={styles.voiceCopy}>
          <AppText variant="heading">{isListening ? "Listening…" : "Say it out loud"}</AppText>
          <AppText variant="caption">
            {isListening ? listeningCopy : "Tap to speak, then tap the same button again to capture."}
          </AppText>
        </View>
      </Pressable>
      <Button
        accessibilityLabel={speakLabel}
          accessibilityState={{ disabled: !isEditable || speech.isBusyElsewhere, busy: isListening }}
        tone={isListening ? "primary" : idleTone}
        onPress={toggleSpeak}
        disabled={!isEditable}
      >
        {idleLabel}
      </Button>
      {isListening ? (
        <>
          <TextInput
            value={liveText}
            onChangeText={useSpeech ? undefined : setFallbackInput}
            placeholder={placeholder}
            placeholderTextColor={colors.mutedText}
            style={styles.input}
            autoFocus={!useSpeech}
            editable={!useSpeech}
          />
          <Button tone="quiet" onPress={resetVoice}>
            Cancel
          </Button>
        </>
      ) : null}
      {speech.error ? <AppText variant="caption" style={styles.voiceError}>{speech.error}</AppText> : null}
    </HeroSurface>
  );
}

export function SoftTextInput({
  value,
  onChangeText,
  placeholder,
  multiline
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  if (multiline) {
    return (
      <View style={styles.softTextWrap}>
        <View style={styles.softTextHeader}>
          <VoiceFieldActions value={value} onChangeText={onChangeText} />
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedText}
          multiline
          style={[styles.input, styles.multiline]}
        />
      </View>
    );
  }
  return <SearchBar value={value} onChangeText={onChangeText} placeholder={placeholder} />;
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    paddingBottom: spacing.sm
  },
  headerTop: {
    gap: spacing.xs
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  headerTitle: {
    flexShrink: 1,
    flex: 1
  },
  sectionHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.xs
  },
  sectionHeadingTitle: {
    flex: 1
  },
  backButton: {
    alignSelf: "flex-start",
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted
  },
  backButtonPressed: {
    opacity: 0.82
  },
  backLabel: {
    color: colors.text,
    fontWeight: "600"
  },
  softCard: {
    backgroundColor: colors.card
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.pill
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  picker: {
    gap: spacing.xs
  },
  contactLink: {
    gap: spacing.sm
  },
  contactSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  contactSearchInput: {
    flex: 1
  },
  softTextWrap: {
    gap: spacing.xs
  },
  softTextHeader: {
    alignItems: "flex-end"
  },
  contactSuggestions: {
    gap: spacing.sm
  },
  contactSuggestion: {
    minHeight: 56,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.md,
    justifyContent: "center"
  },
  contactActions: {
    gap: spacing.sm
  },
  emptyState: {
    gap: spacing.xs,
    paddingVertical: spacing.xl,
    alignItems: "center"
  },
  voiceHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md
  },
  heroMicWrap: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md
  },
  heroMicButton: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.sm
  },
  heroMicListening: {
    backgroundColor: colors.primary
  },
  heroRing: {
    position: "absolute",
    borderRadius: 999,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.primary
  },
  heroRingOuter: {
    width: 148,
    height: 148,
    opacity: 0.35
  },
  heroRingMid: {
    width: 130,
    height: 130,
    opacity: 0.55
  },
  heroMicLabel: {
    textAlign: "center",
    marginTop: spacing.xs
  },
  heroMicHint: {
    textAlign: "center"
  },
  voiceIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center"
  },
  voiceIconActive: {
    backgroundColor: colors.primary
  },
  voiceCopy: {
    flex: 1,
    gap: 2
  },
  input: {
    minHeight: 48,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 16
  },
  multiline: {
    minHeight: 132,
    paddingTop: spacing.md,
    textAlignVertical: "top"
  },
  compactVoice: {
    alignItems: "center",
    gap: spacing.xs
  },
  compactMic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center"
  },
  compactMicPressed: {
    opacity: 0.85
  },
  compactMicMuted: {
    opacity: 0.55
  },
  compactInput: {
    width: 160,
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
    color: colors.text,
    fontSize: 14
  },
  voiceError: {
    color: "#B42318",
    textAlign: "center"
  }
});
