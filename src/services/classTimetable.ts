import type { PlannerTimetable } from "../types/ready4Planner";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type ClassSaveInput = {
  dateText: string;
  startTime: string;
  endTime: string;
  repeatWeekly: boolean;
  endDateText: string;
};

export type ClassSaveResult =
  | { ok: true; dueAt: string | null; timetable: PlannerTimetable | null; note: string }
  | { ok: false; message: string };

function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

function clockLabel(value: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return value.trim();
  }
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/** DD-MM-YYYY as a local calendar date. Empty text is not a date. */
export function parseClassDate(dateText: string): { iso: string; weekday: number; civil: string } | null {
  const match = dateText.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day, 9, 0, 0, 0);
  if (Number.isNaN(date.getTime()) || date.getDate() !== day || date.getMonth() !== month - 1) {
    return null;
  }
  const civil = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { iso: date.toISOString(), weekday: date.getDay(), civil };
}

export function classDateCaption(dateText: string, repeatWeekly: boolean): string {
  const parsed = parseClassDate(dateText);
  if (!parsed) {
    return "Add a date if this class happens on a day. Leave the times blank until you want them saved.";
  }
  const weekday = WEEKDAYS[parsed.weekday] ?? "that day";
  if (!repeatWeekly) {
    return `One class on ${weekday} ${dateText.trim()}. It will not repeat.`;
  }
  return `Repeats every ${weekday}, starting ${dateText.trim()}.`;
}

/**
 * Placeholder 09:00 and 10:00 are hints in the form, not values.
 * An undated class is saved with no timetable.
 * A weekly timetable is created only when the person typed both times and chose repeat.
 */
export function buildClassSave(input: ClassSaveInput): ClassSaveResult {
  const start = input.startTime.trim();
  const end = input.endTime.trim();
  const dated = parseClassDate(input.dateText);
  if ((start || end) && !dated) {
    return {
      ok: true,
      dueAt: null,
      timetable: null,
      note: "Saved without a weekly time. Add a date when you want those times kept."
    };
  }
  if ((start && !end) || (!start && end)) {
    return { ok: false, message: "Enter both a start and an end time, or leave both blank." };
  }
  if (start && end) {
    const startMinutes = parseClock(start);
    const endMinutes = parseClock(end);
    if (startMinutes == null || endMinutes == null) {
      return { ok: false, message: "Use a time like 09:30." };
    }
    if (endMinutes <= startMinutes) {
      return { ok: false, message: "The end time needs to be after the start time." };
    }
  }
  if (!dated) {
    return { ok: true, dueAt: null, timetable: null, note: "Saved. Add a date when you know the day." };
  }
  if (!input.repeatWeekly || !start || !end) {
    return {
      ok: true,
      dueAt: dated.iso,
      timetable: null,
      note: start ? "Saved on that date. Turn on weekly repeat to keep the time each week." : "Saved on that date."
    };
  }
  const endDate = input.endDateText.trim() ? parseClassDate(input.endDateText) : null;
  if (input.endDateText.trim() && !endDate) {
    return { ok: false, message: "The repeat-until date needs to be DD-MM-YYYY." };
  }
  if (endDate && endDate.civil < dated.civil) {
    return { ok: false, message: "The repeat-until date is before the first class." };
  }
  return {
    ok: true,
    dueAt: dated.iso,
    timetable: {
      weekdays: [dated.weekday],
      startTime: clockLabel(start),
      endTime: clockLabel(end),
      startDate: dated.civil,
      endDate: endDate?.civil,
      exceptions: []
    },
    note: `Repeats every ${WEEKDAYS[dated.weekday]} from ${clockLabel(start)} to ${clockLabel(end)}.`
  };
}
