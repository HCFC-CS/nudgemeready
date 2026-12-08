import type { PropsWithChildren } from "react";
import { StyleSheet, Text as RNText, type TextProps } from "react-native";

import { colors, typography } from "../theme/theme";

type Variant = "title" | "heading" | "section" | "body" | "small" | "caption" | "muted" | "accent" | "timer";

/** Sizes only. Line height is left to the font so large text is not clipped by a fixed box. */
export const appTextMetrics = {
  title: { fontSize: typography.title },
  heading: { fontSize: typography.heading },
  section: { fontSize: typography.section },
  small: { fontSize: typography.small },
  timer: { fontSize: typography.timer }
} as const;

export function AppText({
  children,
  variant = "body",
  style,
  ...props
}: PropsWithChildren<TextProps & { variant?: Variant }>) {
  return (
    <RNText {...props} style={[styles.base, styles[variant], style]}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  base: {
    color: colors.text,
    fontFamily: typography.fontFamily.regular,
    fontWeight: "400"
  },
  title: {
    ...appTextMetrics.title,
    fontWeight: "600",
    letterSpacing: -0.5,
    color: colors.text,
    fontFamily: "Georgia"
  },
  heading: {
    ...appTextMetrics.heading,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: colors.text,
    fontFamily: "Georgia"
  },
  section: {
    ...appTextMetrics.section,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors.text
  },
  body: {
    fontSize: typography.body,
    color: colors.text
  },
  small: {
    ...appTextMetrics.small,
    fontWeight: "500",
    color: colors.text
  },
  caption: {
    fontSize: typography.caption,
    fontWeight: "500",
    color: colors.mutedText
  },
  muted: {
    fontSize: typography.body,
    color: colors.mutedText
  },
  accent: {
    fontSize: typography.body,
    fontWeight: "600",
    color: colors.text
  },
  timer: {
    ...appTextMetrics.timer,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    color: colors.text
  }
});
