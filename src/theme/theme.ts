import { Platform } from "react-native";

/** Nudge Me Ready brand palette */
export const brand = {
  warmIvory: "#D9D2C9",
  softTaupe: "#B8ADA1",
  babyBlue: "#7BA8C9",
  babyBlueDark: "#5A8AAF",
  babyBlueSoft: "#B4C9DC",
  /** Text/border blue that stays readable on taupe and ivory. */
  babyBlueInk: "#1A425C",
  softGrey: "#8E959E",
  charcoal: "#3A3F45",
  softGold: "#B8954F",
  /** Gold text and meaningful marks. Darker than softGold so it stays readable on ivory and taupe. */
  softGoldInk: "#46381E",
  midnightBlue: "#152038",
  midnightBlueMuted: "#4A5A6E",
  taupeLight: "#C9C2B8",
  ivoryElevated: "#E6E0D8",
  softRose: "#A65D5D",
  softRoseMuted: "#E8D4D4",
  /** Text/border rose that stays readable on taupe and the soft fill. */
  softRoseInk: "#5A2424",
  calmGreen: "#3F7A5A",
  calmGreenSoft: "#D7E8DE",
  /** Text/border green that stays readable on taupe and the soft fill. */
  calmGreenInk: "#1E4632"
} as const;

export const colors = {
  background: brand.warmIvory,
  warmIvory: brand.warmIvory,
  softTaupe: brand.softTaupe,
  babyBlue: brand.babyBlue,
  babyBlueInk: brand.babyBlueInk,
  softGrey: brand.softGrey,
  charcoal: brand.charcoal,
  midnightBlue: brand.midnightBlue,
  softGold: brand.softGold,
  goldInk: brand.softGoldInk,
  surface: brand.warmIvory,
  surfaceMuted: brand.taupeLight,
  text: brand.midnightBlue,
  mutedText: brand.charcoal,
  accent: brand.softGold,
  primary: brand.babyBlue,
  primaryDark: brand.midnightBlue,
  primaryPressed: brand.babyBlueDark,
  primarySoft: brand.babyBlueSoft,
  secondary: brand.softTaupe,
  softWarning: brand.softTaupe,
  card: brand.softTaupe,
  border: brand.softGrey,
  borderLight: brand.taupeLight,
  success: brand.softGold,
  progress: brand.softGold,
  danger: brand.softRose,
  dangerSoft: brand.softRoseMuted,
  warningInk: brand.softRoseInk,
  done: brand.calmGreen,
  doneSoft: brand.calmGreenSoft,
  ivoryElevated: brand.ivoryElevated,
  fab: brand.babyBlue,
  link: brand.softGoldInk,
  onPrimary: brand.midnightBlue,
  onFab: brand.midnightBlue
};

export const classificationColors = {
  home: {
    background: brand.babyBlueSoft,
    border: brand.babyBlue,
    accent: brand.babyBlueDark
  },
  work: {
    background: brand.taupeLight,
    border: brand.softTaupe,
    accent: brand.charcoal
  },
  school: {
    background: brand.babyBlueSoft,
    border: brand.babyBlue,
    accent: brand.charcoal
  },
  health: {
    background: brand.taupeLight,
    border: brand.softTaupe,
    accent: brand.charcoal
  },
  clubs: {
    background: brand.ivoryElevated,
    border: brand.softGold,
    accent: brand.softGold
  }
};

/** Action chips (Save · Sorted · Later · Ask · Remove) — ink on a pale fill, not wash-on-wash. */
export const actionChipColors = {
  save: {
    color: brand.babyBlueInk,
    borderColor: brand.babyBlueInk,
    backgroundColor: brand.ivoryElevated
  },
  done: {
    color: brand.calmGreenInk,
    borderColor: brand.calmGreenInk,
    backgroundColor: brand.calmGreenSoft
  },
  quiet: {
    color: brand.midnightBlue,
    borderColor: brand.charcoal,
    backgroundColor: brand.ivoryElevated
  },
  danger: {
    color: brand.softRoseInk,
    borderColor: brand.softRoseInk,
    backgroundColor: brand.softRoseMuted
  }
} as const;

export const taskTypeAccentColors: Record<string, string> = {
  task: brand.babyBlueInk,
  taskJob: brand.babyBlueInk,
  subtask: brand.babyBlueInk,
  project: brand.midnightBlue,
  reminder: brand.softGoldInk,
  appointment: brand.babyBlueInk,
  event: brand.softGoldInk,
  list: brand.charcoal,
  alert: brand.midnightBlue,
  occasion: brand.softGoldInk,
  special_day: brand.softGoldInk,
  chore: brand.babyBlueInk,
  routine: brand.babyBlueInk,
  note: brand.charcoal
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999
};

export const typography = {
  title: 28,
  heading: 18,
  section: 14,
  body: 16,
  small: 14,
  caption: 15,
  timer: 56,
  fontFamily: {
    regular: "System",
    medium: "System",
    semibold: "System",
    bold: "System",
    light: "System"
  }
};

export const shadows = {
  sm: Platform.select({
    ios: {
      shadowColor: brand.midnightBlue,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 4
    },
    android: { elevation: 2 },
    default: {}
  }),
  md: Platform.select({
    ios: {
      shadowColor: brand.midnightBlue,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.14,
      shadowRadius: 12
    },
    android: { elevation: 4 },
    default: {}
  }),
  fab: Platform.select({
    ios: {
      shadowColor: brand.midnightBlue,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.24,
      shadowRadius: 10
    },
    android: { elevation: 8 },
    default: {}
  })
};
