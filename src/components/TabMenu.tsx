import Ionicons from "@expo/vector-icons/Ionicons";
import { useNavigation, useNavigationState } from "@react-navigation/native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useReduceMotion } from "../hooks/useReduceMotion";
import { resolveActiveTab } from "../services/tabNavigation";
import { tabFabColors, tabIconColor, tabIconName } from "../services/tabAppearance";
import { pressFeedback } from "../services/pressFeedback";
import { colors, shadows, spacing } from "../theme/theme";
import type { TabParamList } from "../types/navigation";
import type { IoniconName } from "./iconTypes";
import { AppText } from "./Text";
import { useCrew } from "../hooks/useCrew";

export const TAB_MENU_HEIGHT = 72;

type TabItem = {
  label: string;
  screen: keyof TabParamList;
  icon: IoniconName;
  isFab?: boolean;
};

function useActiveTab(): keyof TabParamList | null {
  return useNavigationState((state) => resolveActiveTab(state));
}

export function TabMenu() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const activeTab = useActiveTab();
  const { isSupporterOnly, activeProfile } = useCrew();
  const reduceMotion = useReduceMotion();

  const tabItems: TabItem[] = [
    { label: "Home", screen: "Home", icon: "home-outline" },
    {
      label: isSupporterOnly ? activeProfile.name.split(" ")[0] || "Crew" : "Nudges",
      screen: "Today",
      icon: "notifications-outline"
    },
    { label: "Add", screen: "Capture", icon: "add", isFab: true },
    { label: "Menu", screen: "More", icon: "ellipsis-horizontal" },
    { label: "Focus", screen: "Focus", icon: "disc-outline" }
  ];

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {tabItems.map((item) => {
        const isActive = activeTab === item.screen;

        if (item.isFab) {
          return (
            <Pressable
              key={item.screen}
              accessibilityRole="button"
              accessibilityLabel="Add a nudge"
              accessibilityState={{ selected: isActive }}
              onPress={() => navigation.navigate("Tabs", { screen: item.screen })}
              style={({ pressed }) => [styles.fabWrap, pressFeedback(pressed, reduceMotion, 0.96)]}
            >
              <View
                style={[
                  styles.fab,
                  { backgroundColor: tabFabColors(isActive).background }
                ]}
              >
                <Ionicons name="add" size={28} color={tabFabColors(isActive).foreground} />
                <AppText style={[styles.fabLabel, { color: tabFabColors(isActive).foreground }]}>Add</AppText>
              </View>
            </Pressable>
          );
        }

        return (
          <Pressable
            key={item.screen}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: isActive }}
            onPress={() => navigation.navigate("Tabs", { screen: item.screen })}
            style={({ pressed }) => [styles.item, pressFeedback(pressed, reduceMotion, 0.96)]}
          >
            <Ionicons
              name={tabIconName(item.icon, isActive) as IoniconName}
              size={22}
              color={tabIconColor(isActive)}
            />
            <AppText variant="caption" style={[styles.label, isActive && styles.labelActive]}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
    backgroundColor: colors.ivoryElevated,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    minHeight: TAB_MENU_HEIGHT,
    ...shadows.sm
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 52,
    paddingVertical: spacing.sm
  },
  fabWrap: {
    flex: 1,
    alignItems: "center",
    marginTop: -26
  },
  fab: {
    minWidth: 68,
    minHeight: 68,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    gap: 0,
    ...shadows.fab
  },
  fabLabel: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 0.2
  },
  label: {
    fontWeight: "600",
    color: colors.primaryDark,
    fontSize: 12,
    textAlign: "center"
  },
  labelActive: {
    color: colors.text,
    fontWeight: "800",
    textDecorationLine: "underline"
  }
});
