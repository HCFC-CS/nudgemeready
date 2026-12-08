import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  View
} from "react-native";

import { formatNudgeTypeLabel, getTypeAccent } from "../services/typeAccent";
import { formatWhenLabel } from "../services/reminderDates";
import { colors, radii, shadows, spacing } from "../theme/theme";
import type { NudgeItem, NudgeItemType } from "../types/nudge";
import type { IoniconName } from "./iconTypes";
import { AppText } from "./Text";

const DELETE_WIDTH = 88;
const OPEN_THRESHOLD = 40;

const typeIcons: Partial<Record<NudgeItemType, IoniconName>> = {
  appointment: "calendar-outline",
  event: "ticket-outline",
  occasion: "balloon-outline",
  special_day: "balloon-outline",
  reminder: "notifications-outline",
  task: "checkbox-outline",
  project: "folder-outline",
  routine: "refresh-outline",
  chore: "brush-outline",
  list: "list-outline",
  note: "document-text-outline",
  subtask: "git-commit-outline"
};

export function TypePill({ type }: { type: NudgeItemType }) {
  return (
    <AppText variant="caption" style={styles.typeLabel}>
      {formatNudgeTypeLabel(type).toUpperCase()}
    </AppText>
  );
}

export function NudgeListRow({
  title,
  type,
  meta,
  isDone,
  onPress,
  onToggleDone,
  onDelete,
  onLater,
  onAsk,
  onSmaller
}: {
  title: string;
  type: NudgeItemType;
  meta?: string[];
  isDone?: boolean;
  onPress?: () => void;
  onToggleDone?: () => void;
  onDelete?: () => void;
  onLater?: () => void;
  onAsk?: () => void;
  onSmaller?: () => void;
}) {
  const icon = typeIcons[type] ?? "ellipse-outline";
  const translateX = useRef(new Animated.Value(0)).current;
  const openRef = useRef(false);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Boolean(onDelete) && Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_event, gesture) => {
        if (!onDelete) {
          return;
        }
        const next = openRef.current
          ? Math.min(0, Math.max(-DELETE_WIDTH, -DELETE_WIDTH + gesture.dx))
          : Math.min(0, Math.max(-DELETE_WIDTH, gesture.dx));
        translateX.setValue(next);
      },
      onPanResponderRelease: (_event, gesture) => {
        if (!onDelete) {
          return;
        }
        const shouldOpen = openRef.current ? gesture.dx < 20 : gesture.dx < -OPEN_THRESHOLD;
        openRef.current = shouldOpen;
        Animated.spring(translateX, {
          toValue: shouldOpen ? -DELETE_WIDTH : 0,
          useNativeDriver: true,
          bounciness: 0
        }).start();
      },
      onPanResponderTerminate: () => {
        openRef.current = false;
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0
        }).start();
      }
    })
  ).current;

  const row = (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.rowPressed]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={isDone ? "Undo confirm" : "Confirm — mark sorted"}
        accessibilityHint={isDone ? "Puts this nudge back on your open list" : "Marks sorted and removes it from your open list"}
        accessibilityState={{ checked: isDone }}
        onPress={onToggleDone}
        disabled={!onToggleDone}
        style={styles.checkHit}
      >
        <View style={[styles.check, isDone && styles.checkDone]}>
          {isDone ? <Ionicons name="checkmark" size={16} color={colors.onPrimary} /> : null}
        </View>
      </Pressable>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={20} color={getTypeAccent(type)} />
      </View>
      <View style={styles.main}>
        <TypePill type={type} />
        <AppText variant="heading" style={[styles.title, isDone && styles.titleDone]}>
          {title}
        </AppText>
        {meta?.filter(Boolean).length ? (
          <AppText variant="caption" style={styles.meta}>
            {meta.filter(Boolean).join(" · ")}
          </AppText>
        ) : null}
        {!isDone && (onLater || onSmaller || onAsk || onToggleDone) ? (
          <View style={styles.actions}>
            {onLater ? (
              <RowAction label="Later" onPress={onLater} />
            ) : null}
            {onToggleDone ? (
              <RowAction label="Sorted" onPress={onToggleDone} />
            ) : null}
            {onSmaller ? (
              <RowAction label="Smaller" onPress={onSmaller} />
            ) : null}
            {onAsk ? (
              <RowAction label="Ask" onPress={onAsk} />
            ) : null}
          </View>
        ) : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.text} /> : null}
    </Pressable>
  );

  if (!onDelete) {
    return row;
  }

  return (
    <View style={styles.swipeWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete"
        onPress={onDelete}
        style={({ pressed }) => [styles.deleteAction, pressed && styles.deleteActionPressed]}
      >
        <Ionicons name="trash" size={22} color={colors.danger} />
        <AppText style={styles.deleteLabel}>Delete</AppText>
      </Pressable>
      <Animated.View
        style={[styles.swipeFront, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        {row}
      </Animated.View>
    </View>
  );
}

export function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="section" style={styles.sectionTitle}>{title}</AppText>
      {count !== undefined ? <AppText variant="caption">{count}</AppText> : null}
    </View>
  );
}

export function EmptyStateLight({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.empty}>
      <AppText variant="heading">{title}</AppText>
      <AppText variant="muted">{message}</AppText>
    </View>
  );
}

function RowAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
      style={({ pressed }) => [styles.actionChip, pressed && styles.rowPressed]}
    >
      <AppText style={styles.actionLabel}>{label}</AppText>
    </Pressable>
  );
}
function getDueMeta(item: NudgeItem) {
  const date = item.startDate ?? item.dueDate ?? item.reminderDate;
  if (!date) {
    return [];
  }
  return [formatWhenLabel(date)];
}

export function nudgeRowMeta(item: NudgeItem & { parentProjectName?: string }) {
  return [
    ...getDueMeta(item),
    item.parentProjectName ? item.parentProjectName : "",
    item.contactName ? item.contactName : ""
  ].filter(Boolean);
}

const styles = StyleSheet.create({
  typeLabel: {
    fontWeight: "700",
    letterSpacing: 0.6,
    color: colors.text,
    textTransform: "uppercase"
  },
  swipeWrap: {
    position: "relative",
    overflow: "hidden",
    borderRadius: radii.lg
  },
  swipeFront: {
    backgroundColor: colors.background
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.ivoryElevated,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm
  },
  rowPressed: {
    opacity: 0.92
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center"
  },
  main: {
    flex: 1,
    gap: 2
  },
  title: {
    fontFamily: "Georgia",
    fontWeight: "600"
  },
  titleDone: {
    textDecorationLine: "line-through",
    color: colors.mutedText
  },
  meta: {
    marginTop: 1
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: spacing.xs
  },
  actionChip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center"
  },
  actionLabel: {
    color: colors.primaryDark,
    fontWeight: "700",
    fontSize: 12
  },
  checkHit: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center"
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: "center",
    justifyContent: "center"
  },
  checkDone: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  deleteAction: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: DELETE_WIDTH,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radii.lg
  },
  deleteActionPressed: {
    opacity: 0.88
  },
  deleteLabel: {
    color: colors.danger,
    fontWeight: "700",
    fontSize: 12
  },
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs
  },
  sectionTitle: {
    flexGrow: 1,
    flexShrink: 1
  },
  empty: {
    gap: spacing.xs,
    paddingVertical: spacing.xl,
    alignItems: "center"
  }
});
