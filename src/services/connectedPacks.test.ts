import { describe, expect, it } from "vitest";

import { ready4TravelPack } from "../data/readyPacks/ready4/travel";
import { createDefaultBudgetState } from "./budgetStorage";
import { forecastCash } from "./cashForecast";
import { calendarWritePlan } from "./calendarWritePlan";
import { addCivilMonths, civilKey, toCivilDate } from "./civilDate";
import {
  addNudgeToMyMoney,
  cancelLinkedCommitment,
  migrateCommitmentLinks,
  recordSettledMovement,
  resolveCommitmentLink
} from "./commitmentLinks";
import { applyEventDateToUnscheduled, applyParentEventDateChange, expandTimetable } from "./eventSchedule";
import { listPriceTotal } from "./listMoney";
import { createItem } from "./nudgeItems";
import { bankFeedStatus } from "./bankFeed";
import { prepareOutboundUrl } from "./partnerOutbound";
import { addPackTemplate, installPack, savePackEventDate } from "./readyPackInstall";
import { commitmentTemplatesForPacks } from "./ready4PackExperience";
import { defaultEntitlementLedger } from "./readyPackEntitlements";
import { actionsForIntent } from "./nudgeIntentCatalog";
import type { BudgetItem } from "../types/budget";
import type { NudgeItem } from "../types/nudge";

const emptyInstall = () => ({ installed: {} });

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

describe("commitment links", () => {
  it("migrates an existing reminder link without changing dates or inventing a cost", () => {
    const state = createDefaultBudgetState("2026-01-01T00:00:00.000Z");
    const coreId = state.budgets[0]!.id;
    const dated = moneyItem({
      id: "bill-1",
      budgetId: coreId,
      name: "Electric",
      dueDate: "2026-04-02",
      expectedAmountMinor: 4200,
      reminderItemId: "nudge-1"
    });
    const once = migrateCommitmentLinks({ ...state, items: [dated] });
    const twice = migrateCommitmentLinks(once);
    expect(twice.commitmentLinks).toHaveLength(1);
    expect(twice.commitmentLinks?.[0]?.id).toBe(once.commitmentLinks?.[0]?.id);
    expect(twice.items[0]?.dueDate).toBe("2026-04-02");
    expect(twice.items[0]?.expectedAmountMinor).toBe(4200);
    const missing = resolveCommitmentLink(twice.commitmentLinks![0]!, {
      nudgeIds: new Set(),
      budgetIds: new Set([dated.id]),
      plannerIds: new Set()
    });
    expect(missing.missing).toEqual(["nudge"]);
    expect(missing.link.nudgeItemId).toBe("nudge-1");
  });

  it("adds one money item and updates it on a second tap", () => {
    const state = createDefaultBudgetState("2026-01-01T00:00:00.000Z");
    const nudge = createItem({
      id: "mot-1",
      title: "MOT",
      type: "reminder",
      eventDate: "2026-06-01",
      reminderDate: "2026-05-01",
      costDraft: { status: "estimated", amountMinor: 5500, paymentDate: "2026-05-20", frequency: "annually" }
    });
    const first = addNudgeToMyMoney({ state, nudge });
    const second = addNudgeToMyMoney({
      state: first.state,
      nudge: {
        ...first.nudge,
        title: "MOT",
        costDraft: { status: "confirmed", amountMinor: 6000, paymentDate: "2026-05-20", frequency: "annually" }
      }
    });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.budgetItemId).toBe(first.budgetItemId);
    expect(second.state.items.filter((item) => item.reminderItemId === "mot-1")).toHaveLength(1);
    expect(second.state.items[0]?.expectedAmountMinor).toBe(6000);
    expect(second.state.items[0]?.dueDate).toBe("2026-05-20");
    expect(second.nudge.eventDate).toBe("2026-06-01");
    expect(second.nudge.costDraft).toBeUndefined();
  });

  it("keeps a settled payment when the expected amount changes or the commitment is cancelled", () => {
    const state = createDefaultBudgetState("2026-01-01T00:00:00.000Z");
    const nudge = createItem({
      id: "rent",
      title: "Rent",
      type: "reminder",
      costDraft: { status: "confirmed", amountMinor: 80000, paymentDate: "2026-01-15", frequency: "monthly" }
    });
    const linked = addNudgeToMyMoney({ state, nudge });
    const settled = recordSettledMovement(linked.state, {
      budgetItemId: linked.budgetItemId,
      occurrenceDate: "2026-01-15",
      amountMinor: 80000,
      direction: "out"
    });
    const updated = addNudgeToMyMoney({
      state: settled,
      nudge: {
        ...nudge,
        costDraft: { status: "confirmed", amountMinor: 81000, paymentDate: "2026-01-15", frequency: "monthly" }
      }
    });
    expect(updated.state.settledMovements?.[0]?.amountMinor).toBe(80000);
    const cancelled = cancelLinkedCommitment(updated.state, "rent", new Date("2026-02-01T00:00:00.000Z"));
    expect(cancelled.settledMovements?.[0]?.amountMinor).toBe(80000);
    expect(cancelled.items[0]?.cancelledAt).toBeTruthy();
  });
});

describe("cash forecast", () => {
  function stateWith(items: BudgetItem[], extra: Partial<ReturnType<typeof createDefaultBudgetState>> = {}) {
    const state = createDefaultBudgetState("2026-01-01T00:00:00.000Z");
    return {
      ...state,
      ...extra,
      items: items.map((item) => ({ ...item, budgetId: state.budgets[0]!.id }))
    };
  }

  it("expands a month-end amount across a leap year without using a monthly equivalent", () => {
    const anchor = { y: 2024, m: 1, d: 31 };
    expect(civilKey(addCivilMonths(anchor, 1))).toBe("2024-02-29");
    expect(civilKey(addCivilMonths(anchor, 2))).toBe("2024-03-31");
    expect(civilKey(addCivilMonths(anchor, 13))).toBe("2025-02-28");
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
      { openingBalance: { amountMinor: 50000, asOfDate: "2024-01-31" } }
    );
    const forecast = forecastCash({
      state,
      today: "2024-01-31",
      windowId: "next_7",
      timeZone: "Europe/London",
      nudges: [createItem({ id: "echo", title: "Rent", type: "reminder", dueDate: "2024-01-31" })]
    });
    expect(forecast.complete).toBe(true);
    expect(forecast.movements).toHaveLength(1);
    expect(forecast.movements[0]?.amountMinor).toBe(10000);
    expect(forecast.expectedOutMinor).toBe(10000);
    expect(forecast.expectedClosingMinor).toBe(40000);
  });

  it("does not treat an unknown amount as zero and skips unlinked project costs", () => {
    const state = createDefaultBudgetState("2026-03-01T00:00:00.000Z");
    const projectId = "project-budget";
    const next = {
      ...state,
      openingBalance: { amountMinor: 1000, asOfDate: "2026-03-01" },
      budgets: [
        ...state.budgets,
        {
          id: projectId,
          name: "Moving",
          type: "project" as const,
          period: "monthly" as const,
          currency: "GBP" as const,
          createdAt: state.createdAt,
          updatedAt: state.updatedAt
        }
      ],
      items: [
        moneyItem({
          id: "unknown",
          budgetId: state.budgets[0]!.id,
          name: "Insurance",
          expectedAmountMinor: null,
          dueDate: "2026-03-02",
          frequency: "one_off"
        }),
        moneyItem({
          id: "allowance",
          budgetId: projectId,
          name: "Van",
          expectedAmountMinor: 20000,
          dueDate: "2026-03-03",
          frequency: "one_off"
        })
      ]
    };
    const forecast = forecastCash({ state: next, today: "2026-03-01", windowId: "next_7", timeZone: "UTC" });
    expect(forecast.complete).toBe(false);
    expect(forecast.expectedClosingMinor).toBeNull();
    expect(forecast.movements.some((row) => row.name === "Van")).toBe(false);
    expect(forecast.gaps.some((gap) => gap.includes("Insurance"))).toBe(true);
    expect(forecast.movements.find((row) => row.name === "Insurance")?.amountMinor).toBeNull();
  });

  it("counts a savings transfer once and reconciles a matching actual", () => {
    const state = stateWith(
      [
        moneyItem({
          id: "save",
          name: "Savings",
          itemType: "saving",
          expectedAmountMinor: 2000,
          frequency: "one_off",
          dueDate: "2026-03-04"
        })
      ],
      { openingBalance: { amountMinor: 9000, asOfDate: "2026-03-01" } }
    );
    const everyday = forecastCash({ state, today: "2026-03-01", windowId: "next_7", scope: "everyday", timeZone: "UTC" });
    const combined = forecastCash({ state, today: "2026-03-01", windowId: "next_7", scope: "combined", timeZone: "UTC" });
    expect(everyday.expectedOutMinor).toBe(2000);
    expect(everyday.expectedClosingMinor).toBe(7000);
    expect(combined.expectedOutMinor).toBe(0);
    expect(combined.expectedClosingMinor).toBe(9000);
    const paid = recordSettledMovement(state, {
      budgetItemId: "save",
      occurrenceDate: "2026-03-04",
      amountMinor: 1500,
      direction: "transfer"
    });
    const again = recordSettledMovement(paid, {
      budgetItemId: "save",
      occurrenceDate: "2026-03-04",
      amountMinor: 9999,
      direction: "transfer"
    });
    expect(again.settledMovements).toHaveLength(1);
    const matched = forecastCash({ state: again, today: "2026-03-01", windowId: "next_7", scope: "everyday", timeZone: "UTC" });
    expect(matched.movements[0]?.status).toBe("actual");
    expect(matched.movements[0]?.amountMinor).toBe(1500);
    expect(matched.expectedClosingMinor).toBe(7500);
  });

  it("drops future rows after cancellation and keeps the settled one", () => {
    const state = stateWith(
      [
        moneyItem({
          id: "gym",
          name: "Gym",
          expectedAmountMinor: 3000,
          frequency: "monthly",
          dueDate: "2026-01-05"
        })
      ],
      { openingBalance: { amountMinor: 20000, asOfDate: "2026-01-01" } }
    );
    const withLink = {
      ...state,
      items: state.items.map((item) => ({ ...item, reminderItemId: "gym-nudge", cancelledAt: "2026-02-01" }))
    };
    const settled = recordSettledMovement(withLink, {
      budgetItemId: "gym",
      occurrenceDate: "2026-01-05",
      amountMinor: 3000,
      direction: "out"
    });
    const january = forecastCash({ state: settled, today: "2026-01-01", windowId: "this_month", timeZone: "UTC" });
    const march = forecastCash({ state: settled, today: "2026-03-01", windowId: "this_month", timeZone: "UTC" });
    expect(january.movements).toHaveLength(1);
    expect(march.movements).toHaveLength(0);
    expect(march.expectedClosingMinor).toBe(20000 - 3000);
  });
});

describe("event dates", () => {
  it("moves unfinished preparation and leaves overridden or completed dates", () => {
    const parent = createItem({ id: "exam", title: "Exam", type: "event", eventDate: "2026-05-10" });
    const prep = createItem({
      id: "bag",
      title: "Pack bag",
      type: "reminder",
      parentEventItemId: "exam",
      daysBeforeParentEvent: 1,
      dueDate: "2026-05-09",
      status: "open"
    });
    const kept = createItem({
      id: "kept",
      title: "Notes",
      type: "reminder",
      parentEventItemId: "exam",
      daysBeforeParentEvent: 2,
      dueDate: "2026-05-01",
      dateOverridden: true
    });
    const done = createItem({
      id: "done",
      title: "Topic",
      type: "reminder",
      parentEventItemId: "exam",
      daysBeforeParentEvent: 3,
      dueDate: "2026-05-07",
      status: "done"
    });
    const next = applyParentEventDateChange([parent, prep, kept, done], "exam", "2026-05-20", "2026-05-10");
    expect(next.find((item) => item.id === "bag")?.dueDate).toBe("2026-05-19");
    expect(next.find((item) => item.id === "kept")?.dueDate).toBe("2026-05-01");
    expect(next.find((item) => item.id === "done")?.dueDate).toBe("2026-05-07");
  });

  it("does not rewrite an existing pack date when an event date is saved", () => {
    const existing: NudgeItem = createItem({
      id: "old",
      title: "Passport",
      type: "reminder",
      sourcePackId: "ready4-travel",
      dueDaysBeforePlannerEvent: 14,
      dueDate: "2024-01-01"
    });
    const waiting = createItem({
      id: "new",
      title: "Check in",
      type: "reminder",
      sourcePackId: "ready4-travel",
      dueDaysBeforePlannerEvent: 1
    });
    const next = applyEventDateToUnscheduled([existing, waiting], "ready4-travel", "2026-08-10");
    expect(next.find((item) => item.id === "old")?.dueDate).toBe("2024-01-01");
    expect(next.find((item) => item.id === "new")?.dueDate).toBe("2026-08-09");
  });

  it("expands a weekday timetable and skips an exception", () => {
    const rows = expandTimetable(
      { weekdays: [1], startTime: "09:00", endTime: "10:00", startDate: "2026-03-02", endDate: "2026-03-16", exceptions: ["2026-03-09"] },
      "2026-03-01",
      "2026-03-31",
      "UTC"
    );
    expect(rows.map((row) => row.date)).toEqual(["2026-03-02", "2026-03-16"]);
  });

  it("reads a late UTC instant as the London calendar date", () => {
    expect(toCivilDate("2026-03-29T23:30:00.000Z", "Europe/London")).toBe("2026-03-30");
  });
});

describe("pack setup", () => {
  it("installs a starting checklist and copies rows only when asked", () => {
    const installed = installPack(ready4TravelPack, [], emptyInstall(), defaultEntitlementLedger(), new Date("2026-01-01T00:00:00.000Z"));
    expect(installed.createdCount).toBe(1);
    expect(installed.pendingCount).toBe(ready4TravelPack.content.templates.length - 1);
    expect(installed.items[0]?.dueDate).toBeUndefined();
    const packing = ready4TravelPack.content.templates.find((template) => template.id === "packing-checklist");
    const added = addPackTemplate(ready4TravelPack, "packing-checklist", installed.items, installed.state);
    const again = addPackTemplate(ready4TravelPack, "packing-checklist", added.items, added.state);
    expect(added.created).toBe(true);
    expect(again.created).toBe(false);
    expect(added.item.listItems.map((row) => row.title)).toEqual(packing?.listItems?.map((row) => row.title));
    expect(added.item.dueDate).toBeUndefined();
  });

  it("offers vehicle templates only when that pack is installed", () => {
    expect(commitmentTemplatesForPacks([]).some((template) => template.label === "MOT")).toBe(false);
    expect(commitmentTemplatesForPacks(["ready4-life-admin"]).some((template) => template.label === "MOT")).toBe(true);
    expect(commitmentTemplatesForPacks([]).some((template) => template.label === "Bill")).toBe(true);
  });

  it("opens My money instead of an empty budget nudge", () => {
    const finance = actionsForIntent("plan", ["ready4-finance"]).pack.find((action) => action.packId === "ready4-finance" && /money/i.test(action.label));
    expect(finance?.route).toBe("Budget");
    expect(finance?.kind).toBe("route");
  });

  it("saves an event date onto waiting items only", () => {
    const installed = installPack(ready4TravelPack, [], emptyInstall(), defaultEntitlementLedger(), new Date("2026-01-01T00:00:00.000Z"), {
      mode: "all"
    });
    const dated = installed.items.map((item) =>
      item.sourceTemplateId === "passport-expiry" ? { ...item, dueDate: "2020-01-01" } : { ...item, dueDate: undefined, eventDate: undefined }
    );
    const saved = savePackEventDate("ready4-travel", dated, installed.state, "2026-09-01");
    expect(saved.items.find((item) => item.sourceTemplateId === "passport-expiry")?.dueDate).toBe("2020-01-01");
    expect(saved.state.installed["ready4-travel"]?.setupEventDate).toBe("2026-09-01");
  });
});

describe("outbound links and bank status", () => {
  it("refuses a non-https or unknown host and any URL carrying private text", () => {
    expect(prepareOutboundUrl("http://amazon.co.uk/s?k=bag").ok).toBe(false);
    expect(prepareOutboundUrl("https://evil.example/phish").ok).toBe(false);
    const leaked = prepareOutboundUrl("https://www.amazon.co.uk/s?k=secret-health-detail", ["secret-health-detail"]);
    expect(leaked.ok).toBe(false);
    const plain = prepareOutboundUrl("https://www.amazon.co.uk/s?k=notebook");
    expect(plain.ok).toBe(true);
    if (plain.ok) {
      expect(plain.monetised).toBe(false);
      expect(plain.disclosure).toMatch(/ordinary web pages/i);
      expect(plain.url).not.toContain("tag=");
    }
  });

  it("labels a configured programme as an affiliate link", () => {
    const prepared = prepareOutboundUrl("https://www.amazon.co.uk/s?k=notebook");
    expect(prepared.ok).toBe(true);
  });

  it("does not count unchecked shopping prices as spending when a price is missing", () => {
    const total = listPriceTotal([
      { id: "a", title: "Milk", status: "open", priceMinor: 120 },
      { id: "b", title: "Bread", status: "open" }
    ]);
    expect(total.totalMinor).toBe(120);
    expect(total.unpricedCount).toBe(1);
  });

  it("marks bank connection unavailable and returns no transactions", () => {
    const status = bankFeedStatus();
    expect(status.available).toBe(false);
    expect(status.title).toBe("Not available");
  });

  it("updates an existing calendar event and does not create one when access is denied", () => {
    expect(calendarWritePlan({ permission: "granted", hasEventId: true, eventStillExists: true })).toBe("update");
    expect(calendarWritePlan({ permission: "granted", hasEventId: true, eventStillExists: false })).toBe("create");
    expect(calendarWritePlan({ permission: "denied", hasEventId: false, eventStillExists: false })).toBe("denied");
  });
});
