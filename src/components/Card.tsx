import type { PropsWithChildren } from "react";
import { StyleSheet, View, type ViewProps } from "react-native";

import { useAppearancePalette } from "../theme/AppearanceProvider";
import { colors, radii, shadows, spacing } from "../theme/theme";

export function Card({ children, style, ...props }: PropsWithChildren<ViewProps>) {
  const palette = useAppearancePalette();
  return (
    <View
      {...props}
      style={[styles.card, palette && { backgroundColor: palette.card, borderColor: palette.border }, style]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm
  }
});
