import { themePacks } from "../data/readyPacks/cosmetics";
import type { ThemePackPayload } from "../types/readyPacks";

export type AppearancePalette = {
  background: string;
  surface: string;
  card: string;
  primary: string;
  accent: string;
  text: string;
  mutedText: string;
  onPrimary: string;
  border: string;
  surfaceMuted: string;
};

function hexToRgb(hex: string) {
  const cleaned = hex.replace("#", "");
  const value = Number.parseInt(cleaned, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255] as const;
}

function rgbToHex(rgb: readonly number[]) {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function mix(from: string, toward: string, amount: number) {
  const start = hexToRgb(from);
  const end = hexToRgb(toward);
  return rgbToHex(start.map((channel, index) => Math.round(channel + (end[index] - channel) * amount)));
}

function channel(value: number) {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function contrastRatio(foreground: string, background: string) {
  const [fr, fg, fb] = hexToRgb(foreground);
  const [br, bg, bb] = hexToRgb(background);
  const l1 = 0.2126 * channel(fr) + 0.7152 * channel(fg) + 0.0722 * channel(fb);
  const l2 = 0.2126 * channel(br) + 0.7152 * channel(bg) + 0.0722 * channel(bb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function readableOn(background: string, preferred: string, alternate: string) {
  return contrastRatio(preferred, background) >= contrastRatio(alternate, background) ? preferred : alternate;
}

export function paletteFromTheme(theme: ThemePackPayload): AppearancePalette {
  const mutedText = mix(theme.text, theme.background, 0.28);
  return {
    background: theme.background,
    surface: theme.surface,
    card: theme.surface,
    primary: theme.primary,
    accent: theme.accent,
    text: theme.text,
    mutedText: contrastRatio(mutedText, theme.background) >= 3 ? mutedText : theme.text,
    onPrimary: readableOn(theme.primary, theme.text, theme.background),
    border: mix(theme.text, theme.background, 0.72),
    surfaceMuted: mix(theme.surface, theme.background, 0.45)
  };
}

export function paletteForAppearance(appearanceKey?: string): AppearancePalette | null {
  if (!appearanceKey || appearanceKey === "System") {
    return null;
  }
  const theme = themePacks.find((pack) => pack.content.theme?.appearanceKey === appearanceKey)?.content.theme;
  return theme ? paletteFromTheme(theme) : null;
}
