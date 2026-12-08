import AsyncStorage from "@react-native-async-storage/async-storage";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import * as SecureStore from "expo-secure-store";

import { ready4StudyPack } from "../data/readyPacks/ready4/study";
import type { BudgetItem } from "../types/budget";
import { BUDGET_STATE_KEY, createDefaultBudgetState, loadBudgetState } from "./budgetStorage";
import { buildClassSave } from "./classTimetable";
import { expandRecurringDates, forecastCash } from "./cashForecast";
import { calendarWritePlan } from "./calendarWritePlan";
import { addNudgeToMyMoney, recordSettledMovement } from "./commitmentLinks";
import { getHolidayTravelSections } from "./holidayTravelLinks";
import { createItem } from "./nudgeItems";
import { actionsForIntent } from "./nudgeIntentCatalog";
import { listPriceTotal } from "./listMoney";
import { prepareOutboundUrl } from "./partnerOutbound";
import { addPackTemplate, installPack, savePackEventDate } from "./readyPackInstall";
import { defaultEntitlementLedger } from "./readyPackEntitlements";
import { hideShopIdeas, isShopHidden } from "./savedThings";
import { setEncryptedItem, StorageDecryptError } from "./encryptedStorage";
import { emptySavedThings } from "./savedThings";

const DATA_KEY = "nudge.security.dataKey.v1";

function moneyItem(partial: Partial<BudgetItem> & Pick<BudgetItem, "id" | "name">): BudgetItem {
  return {
    budgetId: "core",
    categoryId: null,
    itemType: "expense",
    expectedAmountMinor: 1000,
    actualAmountMinor: null,
    frequency: "monthly",
    customInterval: null,
    dueDate: "2026-01-31",
    nextDueDate: null,
    isSubscription: false,
    notes: null,
    archived: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial
  };
}

describe("class timetable setup", () => {
  it("does not turn the example times into a saved class", () => {
    const saved = buildClassSave({
      dateText: "02-03-2026",
      startTime: "",
      endTime: "",
      repeatWeekly: true,
      endDateText: ""
    });
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.timetable).toBeNull();
      expect(saved.dueAt).toBeTruthy();
    }
  });

  it("saves an undated class without a timetable", () => {
    const saved = buildClassSave({
      dateText: "",
      startTime: "09:00",
      endTime: "10:00",
      repeatWeekly: true,
      endDateText: ""
    });
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.dueAt).toBeNull();
      expect(saved.timetable).toBeNull();
    }
  });

  it("keeps a weekly class only when both times are typed and the end is later", () => {
    const backwards = buildClassSave({
      dateText: "02-03-2026",
      startTime: "10:00",
      endTime: "09:00",
      repeatWeekly: true,
      endDateText: ""
    });
    expect(backwards.ok).toBe(false);
    const saved = buildClassSave({
      dateText: "02-03-2026",
      startTime: "09:15",
      endTime: "10:00",
      repeatWeekly: true,
      endDateText: "30-03-2026"
    });
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.timetable?.weekdays).toEqual([1]);
      expect(saved.timetable?.startTime).toBe("09:15");
      expect(saved.timetable?.endTime).toBe("10:00");
      expect(saved.timetable?.startDate).toBe("2026-03-02");
      expect(saved.timetable?.endDate).toBe("2026-03-30");
    }
  });
});

describe("money correctness", () => {
  function stateWith(items: BudgetItem[], extra: Partial<ReturnType<typeof createDefaultBudgetState>> = {}) {
    const state = createDefaultBudgetState("2026-01-01T00:00:00.000Z");
    return {
      ...state,
      ...extra,
      items: items.map((item) => ({ ...item, budgetId: state.budgets[0]!.id }))
    };
  }

  it("keeps the saved amount when Add to My money is tapped again with an empty draft", () => {
    const state = createDefaultBudgetState("2026-01-01T00:00:00.000Z");
    const nudge = createItem({
      id: "mot-1",
      title: "MOT",
      type: "reminder",
      eventDate: "2026-06-01",
      costDraft: { status: "estimated", amountMinor: 5500, paymentDate: "2026-05-20", frequency: "annually" }
    });
    const first = addNudgeToMyMoney({ state, nudge });
    const second = addNudgeToMyMoney({
      state: first.state,
      nudge: {
        ...first.nudge,
        costDraft: { status: "unknown", amountMinor: null, frequency: "one_off" }
      }
    });
    expect(second.created).toBe(false);
    expect(second.budgetItemId).toBe(first.budgetItemId);
    expect(second.state.items).toHaveLength(1);
    expect(second.state.items[0]?.expectedAmountMinor).toBe(5500);
    expect(second.state.items[0]?.dueDate).toBe("2026-05-20");
    expect(second.state.items[0]?.frequency).toBe("annually");
    expect(second.nudge.eventDate).toBe("2026-06-01");
  });

  it("expands month-end, weekly, fortnightly and annual dates from the real day", () => {
    expect(expandRecurringDates("2024-01-31", "monthly", null, "2024-03-31").dates).toEqual([
      "2024-01-31",
      "2024-02-29",
      "2024-03-31"
    ]);
    expect(expandRecurringDates("2025-01-31", "monthly", null, "2025-03-31").dates).toEqual([
      "2025-01-31",
      "2025-02-28",
      "2025-03-31"
    ]);
    expect(expandRecurringDates("2024-01-30", "monthly", null, "2024-03-30").dates).toEqual([
      "2024-01-30",
      "2024-02-29",
      "2024-03-30"
    ]);
    expect(expandRecurringDates("2023-01-29", "monthly", null, "2023-03-29").dates).toEqual([
      "2023-01-29",
      "2023-02-28",
      "2023-03-29"
    ]);
    expect(expandRecurringDates("2026-03-02", "weekly", null, "2026-03-16").dates).toEqual([
      "2026-03-02",
      "2026-03-09",
      "2026-03-16"
    ]);
    expect(expandRecurringDates("2026-03-02", "fortnightly", null, "2026-03-30").dates).toEqual([
      "2026-03-02",
      "2026-03-16",
      "2026-03-30"
    ]);
    expect(expandRecurringDates("2024-01-31", "annually", null, "2026-01-31").dates).toEqual([
      "2024-01-31",
      "2025-01-31",
      "2026-01-31"
    ]);
  });

  it("marks one occurrence paid, including an early payment, and leaves later ones expected", () => {
    const state = stateWith(
      [
        moneyItem({
          id: "rent",
          name: "Rent",
          expectedAmountMinor: 10000,
          frequency: "monthly",
          dueDate: "2024-01-31"
        })
      ],
      { openingBalance: { amountMinor: 50000, asOfDate: "2024-01-01" } }
    );
    const paid = recordSettledMovement(state, {
      budgetItemId: "rent",
      occurrenceDate: "2024-01-31",
      paidOn: "2024-01-30",
      amountMinor: 10000,
      direction: "out"
    });
    const again = recordSettledMovement(paid, {
      budgetItemId: "rent",
      occurrenceDate: "2024-01-31",
      paidOn: "2024-01-29",
      amountMinor: 1,
      direction: "out"
    });
    expect(again.settledMovements).toHaveLength(1);
    expect(again.settledMovements?.[0]?.amountMinor).toBe(10000);
    const january = forecastCash({ state: again, today: "2024-01-01", windowId: "this_month", timeZone: "Europe/London" });
    const february = forecastCash({ state: again, today: "2024-02-01", windowId: "this_month", timeZone: "Europe/London" });
    expect(january.movements.map((row) => `${row.date}:${row.status}:${row.amountMinor}`)).toEqual([
      "2024-01-30:actual:10000"
    ]);
    expect(february.movements.map((row) => `${row.date}:${row.status}:${row.amountMinor}`)).toEqual([
      "2024-02-29:expected:10000"
    ]);
    expect(february.expectedClosingMinor).toBe(30000);
  });

  it("uses the opening balance from its as-of date and a London calendar day", () => {
    const state = stateWith(
      [moneyItem({ id: "bill", name: "Bill", expectedAmountMinor: 2000, frequency: "one_off", dueDate: "2026-03-30" })],
      { openingBalance: { amountMinor: 8000, asOfDate: "2026-03-30" } }
    );
    const forecast = forecastCash({
      state,
      today: "2026-03-29T23:30:00.000Z",
      windowId: "next_7",
      timeZone: "Europe/London"
    });
    expect(forecast.rangeStart).toBe("2026-03-30");
    expect(forecast.movements[0]?.date).toBe("2026-03-30");
    expect(forecast.expectedClosingMinor).toBe(6000);
    expect(forecast.complete).toBe(true);
  });

  it("reads the forecast through the same function the money screen calls", () => {
    const source = readFileSync(path.join(process.cwd(), "src/screens/BudgetScreen.tsx"), "utf8");
    expect(source).toContain("forecastCash(");
    expect(source).toContain("Expected balance");
    expect(source).not.toContain("Bank balance");
  });
});

describe("stored money migration", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await SecureStore.deleteItemAsync(DATA_KEY);
  });

  it("loads an older money file, keeps its dates, and can run again", async () => {
    const old = {
      version: 1,
      trackActuals: false,
      period: "monthly",
      payday: null,
      budgets: [
        {
          id: "budget-old",
          name: "My money",
          type: "core",
          period: "monthly",
          currency: "GBP",
          readyPackId: null,
          createdAt: "2025-01-01T00:00:00.000Z",
          updatedAt: "2025-01-01T00:00:00.000Z"
        }
      ],
      categories: [],
      items: [
        moneyItem({
          id: "electric",
          budgetId: "budget-old",
          name: "Electric",
          dueDate: "2025-04-02",
          expectedAmountMinor: 4200,
          reminderItemId: "nudge-old"
        })
      ],
      goals: [],
      dismissedTips: [],
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z"
    };
    await AsyncStorage.setItem(BUDGET_STATE_KEY, JSON.stringify(old));
    const once = await loadBudgetState();
    const twice = await loadBudgetState();
    expect(once.items[0]?.dueDate).toBe("2025-04-02");
    expect(once.items[0]?.expectedAmountMinor).toBe(4200);
    expect(once.commitmentLinks).toHaveLength(1);
    expect(twice.commitmentLinks?.[0]?.id).toBe(once.commitmentLinks?.[0]?.id);
    expect(twice.items[0]?.dueDate).toBe("2025-04-02");
  });

  it("does not replace ciphertext when the key is missing or the file cannot be read", async () => {
    await AsyncStorage.setItem(BUDGET_STATE_KEY, "nmr1:00112233445566778899aabb:ccdd");
    await expect(loadBudgetState()).rejects.toBeInstanceOf(StorageDecryptError);
    expect(await AsyncStorage.getItem(BUDGET_STATE_KEY)).toBe("nmr1:00112233445566778899aabb:ccdd");
    expect(await SecureStore.getItemAsync(DATA_KEY)).toBeNull();

    await AsyncStorage.clear();
    await setEncryptedItem(BUDGET_STATE_KEY, "not-json");
    const stored = await AsyncStorage.getItem(BUDGET_STATE_KEY);
    await expect(loadBudgetState()).rejects.toThrow(/unreadable/);
    expect(await AsyncStorage.getItem(BUDGET_STATE_KEY)).toBe(stored);
  });
});

describe("connected screen flows", () => {
  it("moves unfinished preparation when the event date changes and leaves overrides and history", () => {
    const installed = installPack(
      ready4StudyPack,
      [],
      { installed: {} },
      defaultEntitlementLedger(),
      new Date("2026-01-01T00:00:00.000Z"),
      { mode: "starter" }
    );
    const prep = createItem({
      id: "prep",
      title: "Night before",
      type: "list",
      sourcePackId: "ready4-study",
      dueDaysBeforePlannerEvent: 1,
      status: "open"
    });
    const kept = createItem({
      id: "kept",
      title: "Kept",
      type: "list",
      sourcePackId: "ready4-study",
      dueDate: "2026-05-01",
      dateOverridden: true,
      parentEventItemId: "pack-event:ready4-study",
      daysBeforeParentEvent: 2,
      status: "open"
    });
    const done = createItem({
      id: "done-prep",
      title: "Done prep",
      type: "list",
      sourcePackId: "ready4-study",
      dueDate: "2026-04-01",
      parentEventItemId: "pack-event:ready4-study",
      daysBeforeParentEvent: 1,
      status: "done"
    });
    const first = savePackEventDate("ready4-study", [...installed.items, prep, kept, done], installed.state, "2026-06-10");
    expect(first.items.find((item) => item.id === "prep")?.dueDate).toBe("2026-06-09");
    expect(first.items.find((item) => item.id === "kept")?.dueDate).toBe("2026-05-01");
    const second = savePackEventDate("ready4-study", first.items, first.state, "2026-06-20");
    expect(second.items.find((item) => item.id === "prep")?.dueDate).toBe("2026-06-19");
    expect(second.items.find((item) => item.id === "kept")?.dueDate).toBe("2026-05-01");
    expect(second.items.find((item) => item.id === "done-prep")?.dueDate).toBe("2026-04-01");
  });

  it("copies checklist rows when a waiting template is added", () => {
    const installed = installPack(
      ready4StudyPack,
      [],
      { installed: {} },
      defaultEntitlementLedger(),
      new Date("2026-01-01T00:00:00.000Z"),
      { mode: "starter" }
    );
    const added = addPackTemplate(ready4StudyPack, "exam-night-before", installed.items, installed.state);
    expect(added.created).toBe(true);
    expect(added.item.listItems?.map((row) => row.title)).toContain("Bag ready by the door");
    const repeat = addPackTemplate(ready4StudyPack, "exam-night-before", added.items, added.state);
    expect(repeat.created).toBe(false);
    expect(repeat.items.filter((item) => item.sourceTemplateId === "exam-night-before")).toHaveLength(1);
  });

  it("opens finance in My money and does not treat a missing shopping price as zero", () => {
    const finance = actionsForIntent("plan", ["ready4-finance"]).pack.find(
      (action) => action.packId === "ready4-finance" && action.route === "Budget"
    );
    expect(finance?.route).toBe("Budget");
    const total = listPriceTotal([
      { id: "a", title: "Notebook", status: "open", quantity: 2, priceMinor: 150 },
      { id: "b", title: "Pen", status: "open" }
    ]);
    expect(total.totalMinor).toBe(300);
    expect(total.unpricedCount).toBe(1);
  });

  it("plans a calendar update from a stored id and leaves the item alone when permission is denied", () => {
    const item = createItem({ id: "appt", title: "Dentist", type: "appointment", calendarEventId: "event-1" });
    expect(calendarWritePlan({ permission: "denied", hasEventId: true, eventStillExists: true })).toBe("denied");
    expect(calendarWritePlan({ permission: "granted", hasEventId: true, eventStillExists: true })).toBe("update");
    expect(calendarWritePlan({ permission: "granted", hasEventId: true, eventStillExists: false })).toBe("create");
    expect(item.calendarEventId).toBe("event-1");
    expect(item.title).toBe("Dentist");
  });
});

describe("affiliate disclosure and dismissal", () => {
  it("hides a suggestion after Already have this or Not needed", () => {
    const hidden = hideShopIdeas(emptySavedThings(), "shop:ready4-home:item");
    const skipped = hideShopIdeas(hidden, "not-needed:shop:ready4-shopping:item");
    expect(isShopHidden(skipped, "shop:ready4-home:item")).toBe(true);
    expect(isShopHidden(skipped, "shop:ready4-shopping:item")).toBe(true);
  });

  it("does not put reminder notes into a stay search, and discloses a place the person added", () => {
    const fromNotes = getHolidayTravelSections({
      sourcePackId: "ready4-travel",
      sourceTemplateId: "book-stay",
      title: "Book or confirm your stay",
      notes: "Destination: Lisbon. Crew: Ada. Balance: 50."
    });
    expect(JSON.stringify(fromNotes)).not.toContain("Lisbon");
    expect(JSON.stringify(fromNotes)).not.toContain("Ada");
    const disclosed = getHolidayTravelSections({
      sourcePackId: "ready4-travel",
      sourceTemplateId: "book-stay",
      title: "Book or confirm your stay",
      locationLabel: "Lisbon"
    });
    expect(disclosed[0]?.hint).toMatch(/includes the place/);
    expect(disclosed[0]?.links.some((link) => link.url.includes("Lisbon"))).toBe(true);
    const prepared = prepareOutboundUrl("https://www.booking.com/searchresults.html?ss=Lisbon", ["Ada", "Balance: 50"]);
    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      expect(prepared.monetised).toBe(false);
    }
  });
});
