import { describe, expect, it } from "vitest";

import {
  isCatalogueKindVisible,
  isCosmeticPackKind,
  READY_PACK_COSMETICS_ENABLED,
  READY_PACK_PREVIEW_EXTRAS_ENABLED
} from "./readyPackFeatureFlags";

describe("readyPackFeatureFlags", () => {
  it("shows cosmetics and pack ideas", () => {
    expect(READY_PACK_COSMETICS_ENABLED).toBe(true);
    expect(READY_PACK_PREVIEW_EXTRAS_ENABLED).toBe(true);
  });

  it("shows content and cosmetic packs in the catalogue", () => {
    expect(isCatalogueKindVisible("content")).toBe(true);
    expect(isCatalogueKindVisible("theme")).toBe(true);
    expect(isCatalogueKindVisible("voice")).toBe(true);
    expect(isCatalogueKindVisible("character")).toBe(true);
  });

  it("recognises cosmetic pack kinds", () => {
    expect(isCosmeticPackKind("theme")).toBe(true);
    expect(isCosmeticPackKind("voice")).toBe(true);
    expect(isCosmeticPackKind("character")).toBe(true);
    expect(isCosmeticPackKind("content")).toBe(false);
  });
});
