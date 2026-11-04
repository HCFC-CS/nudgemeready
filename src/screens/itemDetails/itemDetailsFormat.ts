import type { Dispatch, SetStateAction } from "react";

import type { IoniconName } from "../../components/iconTypes";
import { getDefaultGiftIdeas } from "../../services/giftLinks";
import { formatDateInput, formatTimeInput } from "../../services/reminderDates";
import { formatNudgeTypeLabel } from "../../services/typeAccent";
import type { NudgeItem, NudgeItemType, NudgeRepeatRule } from "../../types/nudge";

export function getHeader(type: NudgeItemType) {
  if (type === "task") {
    return "Task Details";
  }
  if (type === "event") {
    return "Event Details";
  }
  if (type === "occasion" || type === "special_day") {
    return "Occasion Details";
  }
  return `${formatTypeLabel(type)} Details`;
}

export function getFieldsForType(type: NudgeItem["type"]) {
  if (type === "task" || type === "subtask") {
    return ["title", "when", "where", "contact", "reminder", "notes"];
  }
  if (type === "appointment") {
    return ["title", "when", "where", "contact", "reminder", "notes"];
  }
  if (type === "reminder") {
    return ["title", "when", "contact", "reminder", "notes"];
  }
  if (type === "routine") {
    return ["title", "when", "reminder", "notes"];
  }
  if (type === "chore") {
    return ["title", "when", "notes"];
  }
  if (type === "project") {
    return ["title", "when", "notes"];
  }
  if (type === "list") {
    return ["title", "when", "notes"];
  }
  if (type === "event") {
    return ["title", "when", "where", "contact", "reminder", "notes"];
  }
  if (type === "occasion" || type === "special_day") {
    return ["title", "when", "contact", "reminder", "notes"];
  }
  return ["title", "notes"];
}

export function getTitleLabel(type: NudgeItemType) {
  if (type === "task" || type === "subtask") {
    return "For what?";
  }
  if (type === "appointment") {
    return "Appointment";
  }
  if (type === "event") {
    return "Event";
  }
  if (type === "occasion" || type === "special_day") {
    return "Occasion";
  }
  return "Title";
}

export function getSuggestedForWhat(title: string) {
  return title.toLowerCase().includes("dentist") ? "Routine check-up" : "";
}

export function getContactSearchHint(title: string) {
  const text = title.toLowerCase();
  if (text.includes("dentist") || text.includes("dental")) {
    return "dentist dental practice surgery";
  }
  if (text.includes("doctor") || text.includes("gp")) {
    return "gp surgery";
  }
  return title;
}

export function formatTypeLabel(type: NudgeItemType) {
  if (type === "event") {
    return "Event";
  }
  if (type === "occasion" || type === "special_day") {
    return "Occasion";
  }
  return type.replace("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function isOccasionLike(type: NudgeItemType) {
  return type === "occasion" || type === "special_day";
}

export function formatDateValue(value?: string) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return formatDateInput(date);
}

export function formatTimeValue(value?: string) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return formatTimeInput(date);
}

export function formatRepeatValue(rule?: NudgeRepeatRule | string) {
  const value = typeof rule === "string" ? rule : rule?.frequency;
  if (value === "daily") {
    return "Daily";
  }
  if (value === "weekly") {
    return "Weekly";
  }
  if (value === "monthly") {
    return "Monthly";
  }
  if (value === "yearly") {
    return "Yearly";
  }
  if (value === "custom") {
    return "Custom";
  }
  return "Never";
}

export function formatRoutineFrequency(rule?: NudgeRepeatRule | string) {
  if (typeof rule === "object" && rule?.frequency === "custom" && rule.customText === "Weekdays") {
    return "Weekdays";
  }
  const value = typeof rule === "string" ? rule : rule?.frequency;
  if (value === "daily") {
    return "Daily";
  }
  if (value === "weekly") {
    return "Weekly";
  }
  if (value === "monthly") {
    return "Monthly";
  }
  if (value === "custom") {
    return "Custom";
  }
  return "Daily";
}

export function getInitialCustomFrequencyText(rule?: NudgeRepeatRule) {
  if (rule?.frequency !== "custom") {
    return "";
  }
  if (!rule.customText || rule.customText === "Weekdays") {
    return "";
  }
  return rule.customText;
}

export const ROUTINE_FREQUENCY_OPTIONS: Array<{ value: string; icon: IoniconName }> = [
  { value: "Daily", icon: "sunny-outline" },
  { value: "Weekdays", icon: "briefcase-outline" },
  { value: "Weekly", icon: "calendar-outline" },
  { value: "Monthly", icon: "calendar-number-outline" },
  { value: "Custom", icon: "options-outline" }
];

export function resolveDateValue(existingValue: string | undefined, dateText: string, timeText?: string) {
  const trimmedDate = dateText.trim();
  if (!trimmedDate) {
    return existingValue;
  }
  const parsedDate = parseDisplayDate(trimmedDate, timeText);
  return parsedDate?.toISOString() ?? trimmedDate;
}

export function resolveReminderDate(
  draft: NudgeItem,
  reminder: string,
  reminderDate: string,
  reminderTime: string
) {
  if (draft.type === "reminder") {
    return resolveDateValue(draft.reminderDate, reminderDate, reminderTime);
  }
  if (!reminder || reminder === "No reminder") {
    return draft.reminderDate;
  }
  return resolveDateValue(draft.reminderDate, reminder);
}

export function parseDisplayDate(dateText: string, timeText?: string) {
  const dateMatch = dateText.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!dateMatch) {
    return undefined;
  }
  const [, day, month, year] = dateMatch;
  const timeMatch = timeText?.match(/^(\d{1,2}):(\d{2})$/);
  const hours = timeMatch ? Number(timeMatch[1]) : 9;
  const minutes = timeMatch ? Number(timeMatch[2]) : 0;
  return new Date(Number(year), Number(month) - 1, Number(day), hours, minutes);
}

export function buildRepeatRule(
  draft: NudgeItem,
  repeatOption: string,
  routineFrequency: string,
  customFrequencyText: string
): NudgeRepeatRule | undefined {
  if (draft.type === "routine" || draft.type === "chore") {
    if (routineFrequency === "Weekdays") {
      return { frequency: "custom", customText: "Weekdays" };
    }
    if (routineFrequency === "Custom") {
      return {
        frequency: "custom",
        customText: customFrequencyText.trim() || undefined
      };
    }
    return { frequency: toRepeatFrequency(routineFrequency) };
  }
  if (draft.type === "reminder") {
    if (repeatOption === "Custom") {
      return {
        frequency: "custom",
        customText: customFrequencyText.trim() || undefined
      };
    }
    return { frequency: toRepeatFrequency(repeatOption) };
  }
  return draft.repeatRule;
}

export function toRepeatFrequency(value: string): NudgeRepeatRule["frequency"] {
  const normalized = value.toLowerCase();
  if (normalized === "daily") {
    return "daily";
  }
  if (normalized === "weekly") {
    return "weekly";
  }
  if (normalized === "monthly") {
    return "monthly";
  }
  if (normalized === "yearly") {
    return "yearly";
  }
  if (normalized === "custom" || normalized === "weekdays") {
    return "custom";
  }
  return "none";
}

export function getInitialListItems(draft: NudgeItem) {
  return draft.listItems;
}

export function getInitialGiftIdeas(draft: NudgeItem) {
  return getDefaultGiftIdeas(draft.title);
}

export function parseVoiceListItem(input: string) {
  return input.replace(/^add\s+/i, "").trim();
}

export function splitListLines(input: string) {
  return input
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

export function addListItem(
  title: string,
  setListItems: React.Dispatch<
    React.SetStateAction<
      Array<{ id: string; title: string; status: "open" | "done" | "paused" | "waiting" | "cancelled" }>
    >
  >,
  clearInput: (value: string) => void
) {
  const lines = splitListLines(title);
  if (!lines.length) {
    return;
  }
  setListItems((current) => [
    ...current,
    ...lines.map((line, index) => ({
      id: `${Date.now()}-${current.length + index}`,
      title: capitalise(line),
      status: "open" as const
    }))
  ]);
  clearInput("");
}

export function appendToNotes(
  capturedText: string,
  setNotes: React.Dispatch<React.SetStateAction<string>>,
  setVoiceNoteUrl: React.Dispatch<React.SetStateAction<string>>,
  voiceNoteUrl: string
) {
  setNotes((current) => [current, capturedText].filter(Boolean).join("\n"));
  setVoiceNoteUrl(voiceNoteUrl);
}

export function capitalise(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

