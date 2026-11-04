import { useId } from "react";
import { StyleSheet, Switch, TextInput, View, type TextInputProps } from "react-native";

import { useOptionalItemEdit } from "../hooks/useItemEdit";
import { isFieldEditable } from "../services/itemPermissions";
import { colors, radii, spacing } from "../theme/theme";
import { HelpTip } from "./HelpTip";
import { AppText } from "./Text";
import { VoiceFieldActions } from "./VoiceFieldActions";

function useFieldEditable(editable?: boolean) {
  const edit = useOptionalItemEdit();
  return isFieldEditable(editable, edit?.editable);
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  multiline = false,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  editable,
  voiceEnabled = true,
  secureTextEntry = false,
  autoCapitalize
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "number-pad" | "email-address" | "decimal-pad" | "phone-pad";
  multiline?: boolean;
  onSubmitEditing?: TextInputProps["onSubmitEditing"];
  returnKeyType?: TextInputProps["returnKeyType"];
  blurOnSubmit?: TextInputProps["blurOnSubmit"];
  editable?: boolean;
  /** Show mic (speech-to-text) and speaker (text-to-speech) controls */
  voiceEnabled?: boolean;
  secureTextEntry?: boolean;
  autoCapitalize?: TextInputProps["autoCapitalize"];
}) {
  const isEditable = useFieldEditable(editable);
  const fieldInstanceId = useId();
  const fieldCaptureId = `field:${label}:${fieldInstanceId}`;
  const resolvedCapitalize =
    autoCapitalize ??
    (secureTextEntry || keyboardType === "email-address" ? "none" : undefined);

  return (
    <View style={styles.group}>
      <View style={styles.labelRow}>
        <AppText variant="caption" style={styles.fieldLabel}>
          {label}
        </AppText>
        {voiceEnabled ? (
          <VoiceFieldActions
            value={value}
            onChangeText={onChangeText}
            editable={isEditable}
            captureId={fieldCaptureId}
            fieldLabel={label}
          />
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline, !isEditable && styles.inputDisabled]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedText}
        keyboardType={keyboardType}
        multiline={multiline}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={returnKeyType}
        blurOnSubmit={blurOnSubmit}
        editable={isEditable}
        secureTextEntry={secureTextEntry}
        autoCapitalize={resolvedCapitalize}
        autoCorrect={secureTextEntry || keyboardType === "email-address" ? false : undefined}
        autoComplete={keyboardType === "email-address" ? "email" : undefined}
        textContentType={keyboardType === "email-address" ? "emailAddress" : undefined}
      />
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onValueChange,
  note,
  helpText,
  disabled
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Short status line only — prefer helpText for longer explanations. */
  note?: string;
  /** Opens a quiet “?” tip instead of cluttering the row. */
  helpText?: string;
  disabled?: boolean;
}) {
  const isEditable = useFieldEditable(disabled === undefined ? undefined : !disabled);

  return (
    <View
      style={styles.toggleRow}
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={helpText ?? note}
      accessibilityState={{ checked: value, disabled: !isEditable }}
    >
      <View style={styles.toggleCopy}>
        <View style={styles.toggleLabelRow}>
          <AppText style={styles.toggleLabel}>{label}</AppText>
          {helpText ? <HelpTip title={label} text={helpText} size={36} /> : null}
        </View>
        {note ? (
          <AppText variant="small" style={{ color: colors.mutedText }}>
            {note}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.card}
        disabled={!isEditable}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.xs
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  input: {
    minHeight: 50,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 16
  },
  multiline: {
    minHeight: 104,
    paddingTop: spacing.md,
    textAlignVertical: "top"
  },
  inputDisabled: {
    opacity: 0.72,
    backgroundColor: colors.background
  },
  toggleRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs
  },
  toggleCopy: {
    flex: 1,
    gap: 2
  },
  toggleLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs
  },
  toggleLabel: {
    flexShrink: 1
  },
  fieldLabel: {
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    flexShrink: 1
  }
});
