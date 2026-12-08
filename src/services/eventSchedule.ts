import type { NudgeItem } from "../types/nudge";
import type { PlannerTimetable } from "../types/ready4Planner";
import { addCivilDays, civilKey, compareCivil, parseCivilDate, toCivilDate, weekdayUtc } from "./civilDate";

export type TimetableOccurrence = {
  date: string;
  startTime?: string;
  endTime?: string;
  location?: string;
};

export function expandTimetable(
  timetable: PlannerTimetable,
  rangeStart: string,
  rangeEnd: string,
  timeZone = "Europe/London"
): TimetableOccurrence[] {
  const start = toCivilDate(rangeStart, timeZone);
  const end = toCivilDate(rangeEnd, timeZone);
  const seriesStart = timetable.startDate ? toCivilDate(timetable.startDate, timeZone) : start;
  const seriesEnd = timetable.endDate ? toCivilDate(timetable.endDate, timeZone) : end;
  if (!start || !end || !seriesStart || !seriesEnd) {
    return [];
  }
  const from = compareCivil(start, seriesStart) > 0 ? start : seriesStart;
  const to = compareCivil(end, seriesEnd) < 0 ? end : seriesEnd;
  const fromDate = parseCivilDate(from);
  const weekdays = new Set(timetable.weekdays);
  const exceptions = new Set((timetable.exceptions ?? []).map((value) => toCivilDate(value, timeZone)).filter(Boolean));
  const moves = new Map(
    (timetable.reschedules ?? [])
      .map((row) => [toCivilDate(row.from, timeZone), toCivilDate(row.to, timeZone)] as const)
      .filter((row): row is [string, string] => Boolean(row[0] && row[1]))
  );
  if (!fromDate) {
    return [];
  }
  const occurrences: TimetableOccurrence[] = [];
  for (let cursor = fromDate, guard = 0; guard < 400; guard += 1) {
    const key = civilKey(cursor);
    if (compareCivil(key, to) > 0) {
      break;
    }
    const moved = moves.get(key);
    const day = moved ?? key;
    const skipped = exceptions.has(key) || (moved ? exceptions.has(day) : false);
    if (!skipped && weekdays.has(weekdayUtc(parseCivilDate(key)!)) && compareCivil(day, from) >= 0 && compareCivil(day, to) <= 0) {
      occurrences.push({
        date: day,
        startTime: timetable.startTime,
        endTime: timetable.endTime,
        location: timetable.location
      });
    }
    cursor = addCivilDays(cursor, 1);
  }
  return occurrences;
}

function shiftCivil(value: string | undefined, from: string, to: string, timeZone: string): string | undefined {
  const current = value ? toCivilDate(value, timeZone) : null;
  const previous = toCivilDate(from, timeZone);
  const next = toCivilDate(to, timeZone);
  if (!current || !previous || !next) {
    return value;
  }
  if (current !== previous) {
    return value;
  }
  return next;
}

/**
 * Move unfinished preparation that still follows the parent.
 * Completed items and dates the person marked as kept stay put.
 */
export function applyParentEventDateChange(
  items: NudgeItem[],
  parentId: string,
  nextEventDate: string,
  previousEventDate?: string,
  timeZone = "Europe/London"
): NudgeItem[] {
  const next = toCivilDate(nextEventDate, timeZone);
  if (!next) {
    return items;
  }
  const parent = items.find((item) => item.id === parentId);
  const previous = previousEventDate ?? parent?.eventDate;
  return items.map((item) => {
    if (item.id === parentId) {
      return item.eventDate === next ? item : { ...item, eventDate: next };
    }
    if (item.parentEventItemId !== parentId) {
      return item;
    }
    if (item.status === "done" || item.status === "cancelled" || item.dateOverridden) {
      return item;
    }
    if (item.daysBeforeParentEvent == null) {
      return item;
    }
    const parentDate = parseCivilDate(next);
    if (!parentDate) {
      return item;
    }
    const due = civilKey(addCivilDays(parentDate, -item.daysBeforeParentEvent));
    const reminderDate =
      previous && item.reminderDate && toCivilDate(item.reminderDate, timeZone) === toCivilDate(previous, timeZone)
        ? shiftCivil(item.reminderDate, previous, due, timeZone)
        : item.reminderDate;
    return {
      ...item,
      dueDate: due,
      eventDate: due,
      reminderDate
    };
  });
}

export function packEventParentId(packId: string) {
  return `pack-event:${packId}`;
}

/** Fill only pack items that are still waiting for a date. Existing dates stay. */
export function applyEventDateToUnscheduled(
  items: NudgeItem[],
  packId: string,
  eventDate: string,
  timeZone = "Europe/London"
): NudgeItem[] {
  const event = toCivilDate(eventDate, timeZone);
  const parsed = event ? parseCivilDate(event) : null;
  if (!event || !parsed) {
    return items;
  }
  return items.map((item) => {
    if (item.sourcePackId !== packId || item.dateOverridden || item.dueDate || item.eventDate) {
      return item;
    }
    if (item.status === "done" || item.status === "cancelled") {
      return item;
    }
    if (item.dueDaysBeforePlannerEvent == null) {
      return item;
    }
    const due = civilKey(addCivilDays(parsed, -item.dueDaysBeforePlannerEvent));
    return {
      ...item,
      dueDate: due,
      parentEventItemId: packEventParentId(packId),
      daysBeforeParentEvent: item.dueDaysBeforePlannerEvent
    };
  });
}
