import type { PropsWithChildren } from "react";
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

import { useReduceMotion } from "../hooks/useReduceMotion";
import { pressFeedback } from "../services/pressFeedback";
import { colors, radii } from "../theme/theme";
import { AppText } from "./Text";

type Tone = "primary" | "secondary" | "quiet" | "warning";
type Size = "default" | "compact";

export function Button({
  children,
  tone = "primary",
  size = "default",
  style,
  ...props
}: PropsWithChildren<Omit<PressableProps, "style"> & { tone?: Tone; size?: Size; style?: StyleProp<ViewStyle> }>) {
  const reduceMotion = useReduceMotion();
  const labelStyle =
    tone === "primary"
      ? styles.onPrimaryLabel
      : tone === "warning"
        ? styles.warningLabel
        : tone === "quiet"
          ? styles.quietLabel
          : styles.label;

  return (
    <Pressable
      {...props}
      accessibilityRole={props.accessibilityRole ?? "button"}
      accessibilityState={{
        ...props.accessibilityState,
        disabled: Boolean(props.disabled) || Boolean(props.accessibilityState?.disabled)
      }}
      style={({ pressed }) => [
        styles.base,
        styles[tone],
        size === "compact" && styles.compact,
        pressFeedback(Boolean(pressed && !props.disabled), reduceMotion),
        props.disabled && styles.disabled,
        style
      ]}
    >
      <AppText style={[labelStyle, size === "compact" && styles.compactLabel]}>{children}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radii.md,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  compact: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.sm
  },
  primary: {
    backgroundColor: colors.primary
  },
  secondary: {
    backgroundColor: colors.secondary
  },
  quiet: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border
  },
  warning: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger
  },
  disabled: {
    opacity: 0.45
  },
  label: {
    fontWeight: "600",
    fontSize: 15,
    textAlign: "center",
    color: colors.text
  },
  onPrimaryLabel: {
    fontWeight: "600",
    fontSize: 15,
    textAlign: "center",
    color: colors.onPrimary
  },
  compactLabel: {
    fontSize: 14
  },
  quietLabel: {
    fontWeight: "600",
    fontSize: 15,
    textAlign: "center",
    color: colors.text
  },
  warningLabel: {
    fontWeight: "600",
    fontSize: 15,
    textAlign: "center",
    color: colors.warningInk
  }
});
