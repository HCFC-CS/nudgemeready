import type { ReadyPackKind } from "../types/readyPacks";

/**
 * Theme packs recolor the screen, cards, and buttons. Voice packs change read-aloud pitch and rate.
 * Character packs show an avatar on Home.
 */
export const READY_PACK_COSMETICS_ENABLED = true;

/**
 * Pack ideas, badges and crew tips are real catalogue content the user can save.
 * There is no remote chatbot. Ideas become editable reminders.
 */
export const READY_PACK_PREVIEW_EXTRAS_ENABLED = true;

export function isCatalogueKindVisible(kind: ReadyPackKind): boolean {
  if (kind === "content") {
    return true;
  }
  return READY_PACK_COSMETICS_ENABLED;
}

export function isCosmeticPackKind(kind: ReadyPackKind): boolean {
  return kind === "theme" || kind === "voice" || kind === "character";
}
