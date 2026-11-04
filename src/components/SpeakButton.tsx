import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useId, useRef } from "react";
import { AccessibilityInfo, Alert, Pressable, StyleSheet, Vibration, View } from "react-native";

import { useSpeechCapture } from "../hooks/useSpeechCapture";
import { useOptionalVoiceCaptureSettings } from "../hooks/useVoiceCaptureSettings";
import { speakToggleAccessibilityLabel } from "../services/speechCapture";
import { speechAvailability, speechUnavailableCopy } from "../services/speechRecognition";
import { releasePlaybackForMicrophone } from "../services/textToSpeech";
import { colors } from "../theme/theme";
import { AppText } from "./Text";

export function SpeakButton({
  onTranscript,
  size = 44,
  disabled,
  captureId,
  fieldLabel
}: {
  onTranscript: (text: string) => void;
  size?: number;
  disabled?: boolean;
  captureId?: string;
  fieldLabel?: string;
}) {
  const generatedId = useId();
  const targetId = captureId ?? generatedId;
  const settings = useOptionalVoiceCaptureSettings();
  const speech = useSpeechCapture(targetId);
  const enabled = settings?.enabled ?? true;
  const availability = speechAvailability(enabled);
  const supported = availability === "ready";
  const unavailableCopy = speechUnavailableCopy(availability);
  const touch = Math.max(size, 44);
  const iconSize = touch <= 44 ? 18 : 20;
  const mountedRef = useRef(true);
  const enabledRef = useRef(enabled);
  const disabledRef = useRef(disabled);
  enabledRef.current = enabled;
  disabledRef.current = disabled;
  const resetRef = useRef(speech.reset);
  resetRef.current = speech.reset;
  const showListening = speech.isListening || speech.isEngaged;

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
    if (!enabled || disabled) {
      resetRef.current();
    }
  }, [enabled, disabled]);

  useEffect(() => {
    if (speech.error) {
      AccessibilityInfo.announceForAccessibility(speech.error);
    }
  }, [speech.error]);

  if (!enabled || disabled) {
    return null;
  }

  function stillOwnsField() {
    return mountedRef.current && enabledRef.current && !disabledRef.current;
  }

  async function handlePress() {
    if (!stillOwnsField()) {
      return;
    }
    if (!supported) {
      Alert.alert("Voice to text", unavailableCopy);
      return;
    }

    if (speech.isListening) {
      const { capturedText } = await speech.finish();
      if (!stillOwnsField() || !capturedText) {
        return;
      }
      onTranscript(capturedText);
      Vibration.vibrate(160);
      return;
    }

    if (speech.isEngaged || speech.isBusyElsewhere) {
      return;
    }

    await releasePlaybackForMicrophone();
    if (!stillOwnsField()) {
      return;
    }
    const started = await speech.start();
    if (!stillOwnsField()) {
      resetRef.current();
      return;
    }
    if (started) {
      Vibration.vibrate(100);
    }
  }

  const idleLabel = speakToggleAccessibilityLabel(
    showListening,
    fieldLabel ? `Speak into ${fieldLabel}` : "Tap to speak"
  );
  const accessibilityLabel = !supported
    ? unavailableCopy
    : speech.isBusyElsewhere
      ? `${idleLabel}. Voice is busy in another field.`
      : speech.error
        ? `${idleLabel}. ${speech.error}`
        : idleLabel;

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled: !supported || Boolean(speech.isBusyElsewhere), busy: showListening }}
        onPress={() => void handlePress()}
        style={({ pressed }) => [
          styles.button,
          { width: touch, height: touch, borderRadius: touch / 2 },
          showListening && styles.buttonActive,
          (!supported || speech.isBusyElsewhere) && styles.buttonMuted,
          pressed && styles.buttonPressed
        ]}
      >
        <Ionicons
          name="mic"
          size={iconSize}
          color={showListening ? colors.onPrimary : colors.primaryDark}
        />
      </Pressable>
      {speech.error ? (
        <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.error}>
          {speech.error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "flex-end",
    flexShrink: 1,
    maxWidth: "75%"
  },
  button: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft
  },
  buttonActive: {
    backgroundColor: colors.accent
  },
  buttonMuted: {
    opacity: 0.7
  },
  buttonPressed: {
    opacity: 0.85
  },
  error: {
    color: "#B42318",
    textAlign: "right"
  }
});
