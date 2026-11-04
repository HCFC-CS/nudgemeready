# ReadyPacks Implementation Plan

## Purpose

Phased plan for ReadyPacks in Nudge Me Ready, adapted to the existing Expo app.
See also `docs/Nudge_Me_Ready_ReadyPacks_Cursor_Build_Spec.md`.

## Review summary

- **Stack:** Expo ~54, React Native, TypeScript, React Navigation, encrypted AsyncStorage.
- **ReadyPacks today:** none before this work.
- **Database / payments:** local encrypted storage only; no IAP SDK yet — entitlement is abstracted for later StoreKit / Play Billing.
- **Order:** docs → shared foundation → Holiday Planner → remaining packs → theme/voice/character → purchases last.

## Phases

### Phase 0 — Project hygiene

- Spec in `docs/Nudge_Me_Ready_ReadyPacks_Cursor_Build_Spec.md`
- This plan in `docs/ReadyPacks_Implementation_Plan.md`
- Root `AGENTS.md` for lasting product rules
- Commit after each major phase when requested

### Phase 1 — Data model

- `src/types/readyPacks.ts` — pack kinds, meta, templates, theme/voice/character payloads
- `NudgeItem` provenance: `sourcePackId`, `sourceTemplateId`, `userEdited`
- Installed-state store: pack id, version, template → item id map

### Phase 2 — Pack catalogue

- Bundled registry in `src/data/readyPacks/`
- `listPacks()`, `getPack(id)`, filter by kind/category

### Phase 3 — Installation and removal

- Preview without writing
- Install creates tagged `NudgeItem`s
- Uninstall removes only pack-sourced items (optionally preserve user-edited)
- Never touch unrelated reminders

### Phase 4 — User customisation

- Editing a pack item sets `userEdited: true`
- Existing snooze / reschedule / dismiss flows unchanged

### Phase 5 — Version updates

- Migrate unedited items when catalogue version increases
- Preserve `userEdited` items

### Phase 6 — Purchases (last)

- Entitlement interface + local purchase ledger (store SDK later)
- Restore purchases in Settings
- Install gated by entitlement (free packs always allowed)

### Phase 7 — Accessibility

- Large targets, brand contrast, accessibility labels, existing `AppText` / components

### Phase 8 — Testing

- Vitest unit tests for install / uninstall / migrate / entitlement / pack templates
- `npm run typecheck` after changes

### Phase 9 — UI

- More → ReadyPacks catalogue and preview screens

### Phase 10 — Holiday Planner first

- Passport, insurance, packing, medication packing, parking, currency, check-in, departure, return-home

### Phase 11 — Remaining content packs

- One module each; health packs labelled organisational support, not medical advice

### Phase 12 — Theme, Voice, Character packs

- Apply via preferences / overlays; placeholder character assets until real art lands

## Non-goals

- Network download of packs (bundled first)
- Replacing Capture / Crew / reminder pipelines
- Building everything in a single unreviewed change set without tests
