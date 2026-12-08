import type { BudgetFrequency, BudgetItem, BudgetState } from "../types/budget";
import type { NudgeItem } from "../types/nudge";
import {
  addCivilDays,
  addCivilMonths,
  civilKey,
  compareCivil,
  parseCivilDate,
  toCivilDate,
  type CivilDate
} from "./civilDate";

export type ForecastWindowId = "next_7" | "next_14" | "this_month" | "next_month";
export type ForecastScope = "everyday" | "combined";

export type ForecastMovement = {
  budgetItemId: string;
  name: string;
  date: string;
  direction: "in" | "out" | "transfer";
  amountMinor: number | null;
  status: "expected" | "actual";
  countsInNet: boolean;
};

export type CashForecast = {
  windowId: ForecastWindowId;
  scope: ForecastScope;
  currency: "GBP";
  rangeStart: string;
  rangeEnd: string;
  openingBalanceMinor: number | null;
  expectedInMinor: number | null;
  expectedOutMinor: number | null;
  expectedClosingMinor: number | null;
  complete: boolean;
  gaps: string[];
  movements: ForecastMovement[];
};

const MAX_STEPS = 520;

function stepDate(anchor: CivilDate, frequency: BudgetFrequency, interval: number | null, index: number): CivilDate | "stop" | "partial" {
  switch (frequency) {
    case "one_off":
      return index === 0 ? anchor : "stop";
    case "weekly":
      return addCivilDays(anchor, 7 * index);
    case "fortnightly":
      return addCivilDays(anchor, 14 * index);
    case "every_4_weeks":
      return addCivilDays(anchor, 28 * index);
    case "every_x_weeks": {
      if (!interval || interval < 1) {
        return index === 0 ? "partial" : "stop";
      }
      return addCivilDays(anchor, 7 * interval * index);
    }
    case "monthly":
      return addCivilMonths(anchor, index);
    case "quarterly":
      return addCivilMonths(anchor, 3 * index);
    case "six_monthly":
      return addCivilMonths(anchor, 6 * index);
    case "annually":
      return addCivilMonths(anchor, 12 * index);
    case "every_x_months": {
      if (!interval || interval < 1) {
        return index === 0 ? "partial" : "stop";
      }
      return addCivilMonths(anchor, interval * index);
    }
    case "custom":
      return index === 0 ? "partial" : "stop";
    default:
      return index === 0 ? anchor : "stop";
  }
}

export function expandRecurringDates(
  anchorValue: string,
  frequency: BudgetFrequency,
  interval: number | null,
  endValue: string | null,
  timeZone = "Europe/London"
): { dates: string[]; partial: boolean } {
  const anchorKey = toCivilDate(anchorValue, timeZone);
  const anchor = anchorKey ? parseCivilDate(anchorKey) : null;
  if (!anchor || !anchorKey) {
    return { dates: [], partial: false };
  }
  const endKey = endValue ? toCivilDate(endValue, timeZone) : null;
  const dates: string[] = [];
  let partial = false;
  for (let index = 0; index < MAX_STEPS; index += 1) {
    const next = stepDate(anchor, frequency, interval, index);
    if (next === "stop") {
      break;
    }
    if (next === "partial") {
      partial = true;
      dates.push(anchorKey);
      break;
    }
    const key = civilKey(next);
    if (endKey && compareCivil(key, endKey) > 0) {
      break;
    }
    dates.push(key);
    if (frequency === "one_off") {
      break;
    }
  }
  return { dates, partial };
}

export function forecastWindow(today: string, windowId: ForecastWindowId): { start: string; end: string } {
  const parsed = parseCivilDate(today);
  if (!parsed) {
    return { start: today, end: today };
  }
  if (windowId === "next_7") {
    return { start: today, end: civilKey(addCivilDays(parsed, 6)) };
  }
  if (windowId === "next_14") {
    return { start: today, end: civilKey(addCivilDays(parsed, 13)) };
  }
  if (windowId === "this_month") {
    const start = civilKey({ ...parsed, d: 1 });
    const end = civilKey({ ...parsed, d: new Date(Date.UTC(parsed.y, parsed.m, 0)).getUTCDate() });
    return { start, end };
  }
  const next = addCivilMonths({ ...parsed, d: 1 }, 1);
  return {
    start: civilKey(next),
    end: civilKey({ ...next, d: new Date(Date.UTC(next.y, next.m, 0)).getUTCDate() })
  };
}

function isLinkedProject(state: BudgetState, item: BudgetItem): boolean {
  if ((state.commitmentLinks ?? []).some((link) => link.budgetItemId === item.id && !link.cancelledAt)) {
    return true;
  }
  return Boolean(item.reminderItemId);
}

function directionFor(item: BudgetItem): ForecastMovement["direction"] {
  if (item.itemType === "income") {
    return "in";
  }
  if (item.itemType === "saving") {
    return "transfer";
  }
  return "out";
}

function signed(movement: ForecastMovement): number {
  if (!movement.countsInNet || movement.amountMinor == null) {
    return 0;
  }
  return movement.direction === "in" ? movement.amountMinor : -movement.amountMinor;
}

/**
 * Cash forecast from dated commitments.
 * Nudges are accepted so callers can pass the same list, and are not added as money.
 * Project allowances are included only when a link and a payment date exist.
 */
export function forecastCash(input: {
  state: BudgetState;
  today: string;
  windowId: ForecastWindowId;
  scope?: ForecastScope;
  timeZone?: string;
  nudges?: NudgeItem[];
}): CashForecast {
  const timeZone = input.timeZone ?? "Europe/London";
  const scope = input.scope ?? "everyday";
  const today = toCivilDate(input.today, timeZone) ?? input.today;
  const window = forecastWindow(today, input.windowId);
  const gaps: string[] = [];
  const movements: ForecastMovement[] = [];
  const seen = new Set<string>();

  const opening = input.state.openingBalance;
  const openingKey = opening ? toCivilDate(opening.asOfDate, timeZone) : null;
  if (!opening || openingKey == null || !Number.isInteger(opening.amountMinor)) {
    gaps.push("Opening balance is missing.");
  } else if (compareCivil(openingKey, window.end) > 0) {
    gaps.push("Opening balance is after this period.");
  }

  for (const item of input.state.items) {
    if (item.archived) {
      continue;
    }
    const budget = input.state.budgets.find((entry) => entry.id === item.budgetId);
    if (!budget) {
      continue;
    }
    if (budget.currency !== "GBP") {
      gaps.push(`${item.name} uses another currency, so it is left out.`);
      continue;
    }
    const project = budget.type === "project";
    if (project && !isLinkedProject(input.state, item)) {
      continue;
    }
    const anchor = item.dueDate || item.nextDueDate;
    if (!anchor) {
      if (item.expectedAmountMinor != null || project) {
        gaps.push(`Date missing for ${item.name}.`);
      }
      continue;
    }
    const expanded = expandRecurringDates(anchor, item.frequency, item.customInterval, item.endDate ?? null, timeZone);
    if (!expanded.dates.length) {
      gaps.push(`Date missing for ${item.name}.`);
      continue;
    }
    if (expanded.partial) {
      gaps.push(`Repeat for ${item.name} was not expanded past the first date.`);
    }
    const cancelOn = item.cancelledAt ? toCivilDate(item.cancelledAt, timeZone) : null;
    const paidOn = item.actualPaidOn ? toCivilDate(item.actualPaidOn, timeZone) : null;
    if (item.actualAmountMinor != null && paidOn && !expanded.dates.includes(paidOn)) {
      gaps.push(`Actual payment for ${item.name} does not match an expected date.`);
    }
    for (const date of expanded.dates) {
      if (cancelOn && compareCivil(date, cancelOn) > 0) {
        continue;
      }
      const key = `${item.id}|${date}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const settled = (input.state.settledMovements ?? []).find(
        (row) => row.budgetItemId === item.id && row.occurrenceDate === date
      );
      const paidOn = settled?.paidOn ? toCivilDate(settled.paidOn, timeZone) : null;
      const paidOnForDate = item.actualPaidOn ? toCivilDate(item.actualPaidOn, timeZone) : null;
      const matchedActual = settled
        ? { amountMinor: settled.amountMinor, direction: settled.direction }
        : paidOnForDate === date && item.actualAmountMinor != null && Number.isInteger(item.actualAmountMinor)
          ? { amountMinor: item.actualAmountMinor, direction: directionFor(item) }
          : null;
      if (!matchedActual && paidOnForDate && paidOnForDate === date && item.actualAmountMinor == null) {
        gaps.push(`Actual payment for ${item.name} has no amount.`);
      }
      const amount = matchedActual ? matchedActual.amountMinor : item.expectedAmountMinor;
      const direction = matchedActual ? matchedActual.direction : directionFor(item);
      const countsInNet = direction === "transfer" ? scope === "everyday" : true;
      movements.push({
        budgetItemId: item.id,
        name: item.name,
        date: paidOn ?? date,
        direction,
        amountMinor: amount,
        status: matchedActual ? "actual" : "expected",
        countsInNet
      });
    }
  }

  movements.sort((a, b) => compareCivil(a.date, b.date) || a.name.localeCompare(b.name));

  const inWindow = (date: string) => compareCivil(date, window.start) >= 0 && compareCivil(date, window.end) <= 0;
  const afterOpening = (date: string) => (openingKey ? compareCivil(date, openingKey) >= 0 : true);

  const bridge = movements.filter((row) => openingKey && compareCivil(row.date, openingKey) >= 0 && compareCivil(row.date, window.start) < 0);
  const shown = movements.filter((row) => inWindow(row.date) && afterOpening(row.date));
  for (const row of [...bridge, ...shown]) {
    if (row.amountMinor == null) {
      gaps.push(`Amount missing for ${row.name}.`);
    }
  }

  const incompleteRows = (rows: ForecastMovement[]) => rows.some((row) => row.amountMinor == null && row.countsInNet);
  let openingBalanceMinor: number | null = opening && openingKey && Number.isInteger(opening.amountMinor) ? opening.amountMinor : null;
  if (openingBalanceMinor != null && openingKey && compareCivil(openingKey, window.start) < 0) {
    if (incompleteRows(bridge) || gaps.some((gap) => gap.startsWith("Opening balance"))) {
      openingBalanceMinor = null;
    } else {
      openingBalanceMinor += bridge.reduce((sum, row) => sum + signed(row), 0);
    }
  }
  if (openingKey && compareCivil(openingKey, window.end) > 0) {
    openingBalanceMinor = null;
  }

  const netKnown = shown.every((row) => !row.countsInNet || row.amountMinor != null);
  const expectedOutMinor = shown.some((row) => row.direction !== "in" && row.countsInNet && row.amountMinor == null)
    ? null
    : shown
        .filter((row) => row.direction !== "in" && row.countsInNet && row.amountMinor != null)
        .reduce((sum, row) => sum + (row.amountMinor ?? 0), 0);
  const uniqueGaps = [...new Set(gaps)];
  const blocked = uniqueGaps.length > 0 || !netKnown || openingBalanceMinor == null;
  const expectedClosingMinor =
    blocked || openingBalanceMinor == null ? null : openingBalanceMinor + shown.reduce((sum, row) => sum + signed(row), 0);

  return {
    windowId: input.windowId,
    scope,
    currency: "GBP",
    rangeStart: openingKey && compareCivil(openingKey, window.start) > 0 && compareCivil(openingKey, window.end) <= 0 ? openingKey : window.start,
    rangeEnd: window.end,
    openingBalanceMinor: blocked && !opening ? null : openingBalanceMinor,
    expectedInMinor: shown.some((row) => row.direction === "in" && row.countsInNet && row.amountMinor == null)
      ? null
      : shown.filter((row) => row.direction === "in" && row.countsInNet && row.amountMinor != null).reduce((sum, row) => sum + (row.amountMinor ?? 0), 0),
    expectedOutMinor,
    expectedClosingMinor,
    complete: !blocked,
    gaps: uniqueGaps,
    movements: shown
  };
}
