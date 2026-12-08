# Nudge me Ready v4 — connected verification

Local check on 7 December 2026, 8:17pm UK. Nothing was committed, published, or built.

## What was confirmed

Git `HEAD` is `0c3b813` (`Keep section and tab labels in midnight ink…`). That matches the commit named for the published JavaScript. This session did not query EAS, so update group `08764a35` was not re-checked. The TestFlight binary 0.4.0 (3) from `2cfa133` was not opened on a phone.

`npx tsc --noEmit --pretty false` exited 0.

`npx vitest run` exited 0: 72 files, 444 tests.

Vitest runs in Node and only includes `src/**/*.test.ts`. There is no React test renderer. The new file `src/services/verificationFlows.test.ts` calls the same functions the screens call. Those are service and flow tests, not rendered-screen tests and not device tests.

## Fixes

| Gap | Change |
| --- | --- |
| Decorative gold `#B8954F` used as control icons (about 1.9:1 on `#D9D2C9`) | Control icons and menu marks use `colors.goldInk` (`#46381E`, above 4.5:1 on the page, cards, and ivory). Gold fills stay decorative. |
| Add tab, when selected, used midnight text on `#5A8AAF` (4.39:1) | `tabFabColors` in `src/services/tabAppearance.ts`. Selected Add is ivory on midnight. Resting Add stays midnight on baby blue. `TabMenu` uses it. |
| Selected tabs were colour-only | Unchanged: a selected tab still uses a filled icon as well as colour. |
| Fixed line heights on scaled text | Removed from the item title, notes field, shop hint, share note, help mark, and crew subtitle. |
| Reduce Motion | Shared buttons and the tab bar still use `pressFeedback` / `decorativePress`. New forecast, timetable, guest, and shop controls do not scale. |
| Class times 09:00–10:00 saved without being shown | `buildClassSave` in `src/services/classTimetable.ts`. Study planner **My classes** shows start, end, weekly repeat, and an optional end date. Empty fields are not saved as 09:00. An undated class gets no timetable. End time must be later than start. Existing saved classes are not rewritten. |
| Second **Add to My money** wiped the amount | `addNudgeToMyMoney` keeps the stored amount, payment date, and frequency when the new draft is empty. The card keeps the draft on screen. |
| One payment changing later months | A settled row is one occurrence. A second tap for the same date is ignored. `paidOn` can record an earlier or later day without a second expected row. Later occurrences stay expected. |
| Opening a bad money file replaced it with an empty budget | `loadBudgetState` throws and does not write. A missing encryption key does not create a new key over ciphertext. `useBudget` does not save until a read succeeds. |
| Parent date did not move preparation | **Event date** on a pack planner calls `savePackEventDate`. The first save dates waiting preparation. A later save moves unfinished linked preparation. Hand-set dates and finished items stay. |
| Stay search used reminder notes | A stay link includes a place only from the item’s place field, and the hint says so. |
| **Not needed** did not persist | It is stored beside **I already have this** and both hide that suggestion. |

Forecast totals on My money call `forecastCash` (`src/screens/BudgetScreen.tsx`). The “Left” figure above that card is still the older monthly summary.

## Commands

```text
npx tsc --noEmit --pretty false
npx vitest run
```

Typecheck: exit 0. Tests: 72 files, 444 passed, 8:17pm UK.

## Service tests and what they are not

`src/services/verificationFlows.test.ts` covers timetable setup, month-end and leap dates, weekly, fortnightly and annual recurrence, one occurrence paid, an early payment, a repeat money tap, encrypted-file load, unreadable files, parent-date moves, template checklist copy, the finance route, shopping prices, calendar write plans, and affiliate dismissal.

`src/theme/contrast.test.ts` measures the real page colour `#D9D2C9`, card taupe, ivory, tab icons, and both Add-tab states.

No test mounts a screen. No test runs VoiceOver.

## Release compatibility

`app.config.js` still sets version `0.4.0`, scheme `nudge-me-v4`, bundle `com.helencunliffe.nudgeme.v4`, and `runtimeVersion.policy` `appVersion`. This verification did not change that runtime.

The money, timetable, forecast, and link changes are JavaScript. Calendar permission strings were already in `app.json`. They were not edited here.

The working tree also contains an uncommitted iOS config plugin, `plugins/withSiriNudgeCapture.js`, referenced from `app.config.js`. It writes an App Intent Swift file into the Xcode project. That is not in commit `0c3b813`. A JavaScript update cannot compile it into the installed 0.4.0 binary. Shipping the whole working tree needs a new binary for Siri. The connected-pack fixes themselves do not.

Bank connection stays unavailable. No provider, credentials, or fixture transactions were added. See `docs/bank-feed.md`.

## Still pending on a phone

VoiceOver, large text, Reduce Motion, offline use, an existing encrypted store, calendar permission, and the new timetable and money screens. Usability is not proven. Packs are not fully complete while those checks are blank.

## iPhone checklist

| Test | Exact navigation path | Expected result | Result |
| --- | --- | --- | --- |
| Fresh install, zero packs | Open the app. Use Home, Nudges, Add, Menu, Focus. Menu → Ready4Packs. Menu → Money. Add a reminder and leave Date or cost closed. | Core screens open with no pack. My money shows Expected balance, not a bank balance. | |
| Existing encrypted data | Install this local build over a phone that already has v4 data. Open Nudges, then Menu → Money. | Old reminders and dates are still there. My money does not look emptied. If it cannot be read, the message says nothing was replaced. | |
| Pack install and removal | Menu → Ready4Packs → Study → Install → Open planner. Edit one item. Return → Uninstall → Remove unedited only. | One starter item is added first. The edited item remains. Other pack-only choices disappear. | |
| Timetable editing | Study planner → My classes. Leave start and end blank, add a title and a date, tap Add here. Add another with start 09:15, end 10:00, and Repeats weekly. Try end 09:00 after start 10:00. | The first class has a date and no weekly time. The second repeats on that weekday at the typed times. The backwards time stays on screen with an explanation and is not saved. | |
| Parent-date change | On the same planner, set Event date, tap Save event date, then change it and save again. Finish one preparation item and set another date by hand first. | Unfinished preparation that follows the event moves. The finished item and the hand-set date stay. | |
| Renewal link, then tap again | Nudges → a reminder → Date or cost → payment date, cost, Every year → Add to My money. Tap Add to My money again. Menu → Money. | One commitment. The amount and payment date are still there. The event date on the reminder is unchanged. | |
| Month-end bill and one payment | Menu → Money. Add a monthly bill due on the 31st. Save an opening balance and its date. Open This month, tap Mark paid once, then open Next month. | The 31st becomes the 28th or 29th in February. The paid month shows Paid on that one date. The next month is still Expected at the same amount. | |
| Calendar denied, then update | Nudges → an Appointment → Link to phone / email calendar. Deny permission. Allow it later, save, then save again. | Denial does not create an event and the appointment text stays. The second save updates the same phone event. | |
| VoiceOver, large text, Reduce Motion | iPhone Settings → Accessibility. Turn each on, then walk the tabs, Date or cost, My classes, Expected balance, and Help me find it. | Labels are spoken. Text is not clipped. Presses do not bounce when Reduce Motion is on. | |
| Affiliate dismissal | Nudges → a Home or Shopping item → Help me find it. Tap I already have this. Open another and tap Not needed. Open a Medication item. | The dismissed section stays hidden after leaving the screen. Medication shows no shop section. Links open only after a tap. With no tracking id, the line says they are ordinary web pages. | |
| Offline | Airplane mode. Open Home, Nudges, Menu → Money, and an installed pack planner. | Those screens open from the phone. No bank connection is offered as working. | |
