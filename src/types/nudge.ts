export type NudgeItemType =
  | "task"
  | "project"
  | "subtask"
  | "appointment"
  | "reminder"
  | "routine"
  | "chore"
  | "list"
  | "event"
  | "occasion"
  | "special_day"
  | "note";

export type NudgeItemStatus = "open" | "done" | "paused" | "waiting" | "cancelled";

export type NudgePriority = "not_urgent" | "soon" | "important" | "needs_attention";
export type NudgeEnergyLevel = "low" | "medium" | "high";
export type NudgeEstimatedEffort = "tiny" | "small" | "medium" | "large";

export type NudgeRepeatRule = {
  frequency: "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";
  customText?: string;
};

export type NudgeLocation = {
  label?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
};

export type DocumentCategory =
  | "identity"
  | "driving"
  | "mobility"
  | "access"
  | "tax"
  | "insurance"
  | "medical"
  | "other";

export type NudgeAttachment = {
  id: string;
  name: string;
  url: string;
  mimeType?: string;
  category?: DocumentCategory;
  label?: string;
  addedAt?: string;
};

export type EventPrepStep = {
  id: string;
  title: string;
  durationMinutes: number;
  status?: NudgeItemStatus;
};

export type NudgeListItem = {
  id: string;
  title: string;
  status: NudgeItemStatus;
  /** Optional shopping quantity. Missing is not zero. */
  quantity?: number | null;
  /** Optional price in minor units. Missing is not zero and is not spending. */
  priceMinor?: number | null;
};

export type CostStatus = "unknown" | "estimated" | "confirmed";

/** Draft until “Add to My money”. After linking, the money item is authoritative. */
export type CostDraft = {
  status: CostStatus;
  amountMinor: number | null;
  paymentDate?: string;
  frequency?: import("./budget").BudgetFrequency;
  customInterval?: number | null;
  endDate?: string;
  itemType?: import("./budget").BudgetItemType;
};

export type ListShare = {
  membershipId: string;
  memberName: string;
  sharedAt: string;
  canEdit: boolean;
};

export type RsvpStatus = "not_sent" | "invited" | "yes" | "no" | "unsure";

export type AppointmentGuest = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  source: "email" | "contact";
  rsvp?: RsvpStatus;
};

export type NudgeCreatorType = "nudgee" | "supporter";

export type NudgeCreator = {
  type: NudgeCreatorType;
  id: string;
  name: string;
};

export interface NudgeItem {
  id: string;
  title: string;
  type: NudgeItemType;
  status: NudgeItemStatus;
  createdBy?: NudgeCreator;
  isLocked?: boolean;
  parentId?: string;
  children: string[];
  createdAt: string;
  updatedAt: string;
  dueDate?: string;
  startDate?: string;
  endDate?: string;
  reminderDate?: string;
  repeatRule?: NudgeRepeatRule;
  location?: NudgeLocation;
  contactId?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  notes?: string;
  voiceNoteUrl?: string;
  speakingReminderText?: string;
  nudgeEveryTenMinutesUntilDone?: boolean;
  notifyNudgerIfNotDone?: boolean;
  reminderNotificationIds?: string[];
  attachments: NudgeAttachment[];
  priority?: NudgePriority;
  energyLevel?: NudgeEnergyLevel;
  estimatedEffort?: NudgeEstimatedEffort;
  listItems: NudgeListItem[];
  sharedWith?: ListShare[];
  progress: number;
  needsCard?: boolean;
  needsPresent?: boolean;
  cardReminderAt?: string;
  giftReminderAt?: string;
  homeLocation?: NudgeLocation;
  eventTravelMinutes?: number;
  eventReadyMinutes?: number;
  eventPrepSteps?: EventPrepStep[];
  guests?: AppointmentGuest[];
  syncToCalendar?: boolean;
  calendarId?: string;
  calendarEventId?: string;
  /** ReadyPack that created this item, if any. */
  sourcePackId?: string;
  /** Template id within the ReadyPack. */
  sourceTemplateId?: string;
  /** Planner event this list date is anchored to (e.g. exam). */
  anchorPlannerItemId?: string;
  /** Days before the anchored planner event for this list’s due date. */
  dueDaysBeforePlannerEvent?: number;
  /** True once the user has customised a pack-sourced item. */
  userEdited?: boolean;
  /** Core “What do you want to do?” intent — never requires a Ready4 pack. */
  nudgeIntent?: import("./nudgeIntents").NudgeIntent;
  /**
   * One Siri capture. A repeated intent with the same id updates nothing.
   * Stored on the nudge itself so there is no second reminder list.
   */
  siriInvocationId?: string;
  /**
   * Last time we offered a “this doesn’t seem to be working” adaptation.
   * Used only to avoid repeating the prompt too soon — never as a penalty.
   */
  adaptationOfferedAt?: string;
  /** Event or renewal date. Not the reminder and not the payment date. */
  eventDate?: string;
  eventEndDate?: string;
  /** Short subject such as a vehicle. Not an asset register. */
  subjectLabel?: string;
  providerName?: string;
  costDraft?: CostDraft;
  /** Parent nudge whose event date drives this preparation step. */
  parentEventItemId?: string;
  daysBeforeParentEvent?: number;
  /** When true, moving the parent date leaves this date alone. */
  dateOverridden?: boolean;
}

export type NudgeItemInput = Partial<
  Omit<NudgeItem, "id" | "children" | "attachments" | "listItems" | "progress">
> & {
  title: string;
  type: NudgeItemType;
  id?: string;
  children?: string[];
  attachments?: NudgeAttachment[];
  listItems?: NudgeListItem[];
  progress?: number;
};

export type NudgeItemWithParent = NudgeItem & {
  parentProjectName?: string;
};
