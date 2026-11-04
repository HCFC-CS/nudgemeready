import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ItemTypeForms } from "./itemDetails/ItemTypeForms";
import {
  getSuggestedForWhat,
  isOccasionLike,
  formatDateValue,
  formatTimeValue,
  formatRepeatValue,
  formatRoutineFrequency,
  getInitialCustomFrequencyText,
  resolveDateValue,
  resolveReminderDate,
  buildRepeatRule,
  getInitialListItems,
  getInitialGiftIdeas
} from "./itemDetails/itemDetailsFormat";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { DocumentAttachmentsPanel } from "../components/DocumentAttachmentsPanel";
import { PreReminderChips } from "../components/PreReminderChips";
import { Field, ToggleRow } from "../components/FormControls";
import { FrequencyDropdown } from "../components/FrequencyDropdown";
import { CalendarLinkCard } from "../components/CalendarLinkCard";
import { DatePickerField } from "../components/DatePickerField";
import { DateTimeFields } from "../components/DateTimeFields";
import { EventPrepPlanner } from "../components/EventPrepPlanner";
import { GuestsEditor } from "../components/GuestsEditor";
import { ListPlannerDateLink } from "../components/ListPlannerDateLink";
import { LocationFinderField } from "../components/LocationFinderField";
import { TimePickerField } from "../components/TimePickerField";
import { OccasionShoppingPrompts } from "../components/OccasionShoppingPrompts";
import { HolidayTravelLinks } from "../components/HolidayTravelLinks";
import { AdhdDistractionLinks } from "../components/AdhdDistractionLinks";
import { ReadyPackShopLinks } from "../components/ReadyPackShopLinks";
import { PackProvenanceBanner } from "../components/PackProvenanceBanner";
import { NudgeFlowActions } from "../components/NudgeFlowActions";
import { TaskBreakdownSuggestions } from "../components/TaskBreakdownSuggestions";
import { MakeItSmallerCard } from "../components/MakeItSmallerCard";
import { SpeakingReminderPlayer } from "../components/SpeakingReminderPlayer";
import type { IoniconName } from "../components/iconTypes";
import {
  CategoryChip,
  ContactLink,
  PageHeaderWithEdit,
  PrimaryButton,
  ReminderPicker,
  SecondaryButton,
  SoftCard,
  VoiceCaptureButton
} from "../components/NudgeComponents";
import { ListShareSheet } from "../components/ListShareSheet";
import { Screen } from "../components/Screen";
import { AppText } from "../components/Text";
import { VoiceFieldActions } from "../components/VoiceFieldActions";
import type { MockContact } from "../data/mockData";
import { ItemEditProvider, useItemEdit } from "../hooks/useItemEdit";
import { useCrew } from "../hooks/useCrew";
import { useNudgeItems } from "../hooks/useNudgeItems";
import { useReady4Planner } from "../hooks/useReady4Planner";
import { useReadyPacks } from "../hooks/useReadyPacks";
import { useRewardBank } from "../hooks/useRewardBank";
import { resolveItemCreator } from "../services/itemPermissions";
import { getDefaultGiftIdeas } from "../services/giftLinks";
import { getListSuggestions } from "../services/listSuggestions";
import { getUnsharedMembers, shareListWithMember, unshareListWithMember } from "../services/listSharing";
import { defaultEventPrepSteps } from "../services/eventPrepTimeline";
import { getLocationLabel } from "../services/placeSearch";
import { formatDateInput, formatTimeInput, getReminderAt, getReminderParts } from "../services/reminderDates";
import { createItem, getChildrenForParent } from "../services/nudgeItems";
import {
  buildBreakdownListItems,
  buildStepReminderSchedule,
  formatBreakdownNotes,
  type TaskBreakdownPlan
} from "../services/taskBreakdowns";
import { isWhatHelpsTemplate, resolveWhatHelpsItemId } from "../services/ready4WhatHelps";
import {
  appointmentStartAt,
  detectSelectedAppointmentReminders,
  syncAppointmentReminderChildren,
  type AppointmentReminderOption
} from "../services/appointmentReminders";
import { getPlannerConfig } from "../services/ready4PlannerConfigs";
import { removeItemFromPhoneCalendar, syncItemToPhoneCalendar } from "../services/calendarSync";
import { formatNudgeTypeLabel } from "../services/typeAccent";
import { colors, radii, shadows, spacing, taskTypeAccentColors } from "../theme/theme";
import type {
  AppointmentGuest,
  ListShare,
  NudgeAttachment,
  NudgeItem,
  NudgeItemStatus,
  NudgeItemType,
  NudgeLocation,
  NudgeRepeatRule,
  EventPrepStep
} from "../types/nudge";
import type { RootStackParamList } from "../types/navigation";

type Props = NativeStackScreenProps<RootStackParamList, "ItemDetails">;

export function ItemDetailsScreen(props: Props) {
  const draft = props.route.params.draft;
  return (
    <ItemEditProvider item={draft}>
      <ItemDetailsScreenContent {...props} />
    </ItemEditProvider>
  );
}

function ItemDetailsScreenContent({ navigation, route }: Props) {
  const draft = route.params.draft;
  const { saveItem, items, deleteNudgeItem } = useNudgeItems();
  const { earn } = useRewardBank();
  const { installState, packs } = useReadyPacks();
  const { state: plannerState, updateItem: updatePlannerItem } = useReady4Planner();
  const { myCrewMembers, activeProfile } = useCrew();
  const { editable, isLocked } = useItemEdit();
  const [title, setTitle] = useState(draft.title);
  const [when, setWhen] = useState(formatDateValue(draft.startDate ?? draft.dueDate ?? draft.reminderDate));
  const [where, setWhere] = useState(draft.location?.label ?? draft.location?.address ?? "");
  const [reminder, setReminder] = useState(formatDateValue(draft.reminderDate));
  const [notes, setNotes] = useState(draft.notes ?? "");
  const [voiceNoteUrl, setVoiceNoteUrl] = useState(draft.voiceNoteUrl ?? "");
  const [anchorPlannerItemId, setAnchorPlannerItemId] = useState(draft.anchorPlannerItemId);
  const dueDaysBeforePlannerEvent = useMemo(() => {
    if (draft.dueDaysBeforePlannerEvent !== undefined) {
      return draft.dueDaysBeforePlannerEvent;
    }
    const pack = packs.find((entry) => entry.id === draft.sourcePackId);
    const template = pack?.content.templates.find((entry) => entry.id === draft.sourceTemplateId);
    return template?.dueDaysBeforePlannerEvent ?? 0;
  }, [draft.dueDaysBeforePlannerEvent, draft.sourcePackId, draft.sourceTemplateId, packs]);
  const [forWhat, setForWhat] = useState(getSuggestedForWhat(draft.title));
  const [selectedWhen, setSelectedWhen] = useState("");
  const [selectedReminder, setSelectedReminder] = useState(reminder || "No reminder");
  const [linkedContact, setLinkedContact] = useState<MockContact | undefined>();
  const [appointmentTime, setAppointmentTime] = useState(formatTimeValue(draft.startDate));
  const [travelTime, setTravelTime] = useState("");
  const [appointmentReminders, setAppointmentReminders] = useState<AppointmentReminderOption[]>(() => {
    const existing = detectSelectedAppointmentReminders(getChildrenForParent(items, draft.id));
    return existing.length ? existing : ["1 day before", "1 hour before"];
  });
  const customApptReminderParts = getReminderParts(
    getChildrenForParent(items, draft.id).find((child) => child.sourceTemplateId === "appt-pre-custom")?.reminderDate
  );
  const [customApptReminderDate, setCustomApptReminderDate] = useState(customApptReminderParts.date);
  const [customApptReminderTime, setCustomApptReminderTime] = useState(
    customApptReminderParts.time || "09:00"
  );
  const [reminderDate, setReminderDate] = useState(formatDateValue(draft.reminderDate ?? draft.dueDate));
  const [reminderTime, setReminderTime] = useState(formatTimeValue(draft.reminderDate ?? draft.dueDate));
  const [notificationOption, setNotificationOption] = useState("Push");
  const [repeatOption, setRepeatOption] = useState(formatRepeatValue(draft.repeatRule));
  const [routineFrequency, setRoutineFrequency] = useState(formatRoutineFrequency(draft.repeatRule));
  const [customFrequencyText, setCustomFrequencyText] = useState(getInitialCustomFrequencyText(draft.repeatRule));
  const [routineTime, setRoutineTime] = useState(formatTimeValue(draft.reminderDate));
  const [linkedParent, setLinkedParent] = useState(draft.parentId ? "Linked item" : "");
  const [repeatsYearly, setRepeatsYearly] = useState(
    draft.repeatRule?.frequency === "yearly" || draft.type === "occasion" || draft.type === "special_day"
  );
  const [giftIdeas, setGiftIdeas] = useState(getInitialGiftIdeas(draft));
  const [newGiftIdea, setNewGiftIdea] = useState("");
  const cardReminderParts = getReminderParts(draft.cardReminderAt);
  const giftReminderParts = getReminderParts(draft.giftReminderAt);
  const [needsCard, setNeedsCard] = useState(draft.needsCard ?? false);
  const [needsPresent, setNeedsPresent] = useState(draft.needsPresent ?? false);
  const [cardReminderDate, setCardReminderDate] = useState(cardReminderParts.date);
  const [cardReminderTime, setCardReminderTime] = useState(cardReminderParts.time || "09:00");
  const [giftReminderDate, setGiftReminderDate] = useState(giftReminderParts.date);
  const [giftReminderTime, setGiftReminderTime] = useState(giftReminderParts.time || "09:00");
  const [projectGoal, setProjectGoal] = useState(draft.type === "project" ? draft.notes ?? "" : "");
  const [noteFollowUp, setNoteFollowUp] = useState("No follow-up");
  const [plans, setPlans] = useState("");
  const [budget, setBudget] = useState("");
  const [specialDayReminders, setSpecialDayReminders] = useState([
    "1 month before",
    "2 weeks before",
    "1 week before",
    "1 day before"
  ]);
  const [listItems, setListItems] = useState(
    getInitialListItems(draft).map((item, index) => ({
      id: item.id || `list-item-${index}`,
      title: item.title,
      status: item.status
    }))
  );
  const [newListItem, setNewListItem] = useState("");
  const [voiceListInput, setVoiceListInput] = useState("");
  const [sharedWith, setSharedWith] = useState<ListShare[]>(draft.sharedWith ?? []);
  const [shareOpen, setShareOpen] = useState(false);
  const [showReminderContact, setShowReminderContact] = useState(Boolean(draft.contactId || draft.contactName));
  const [showReminderNotes, setShowReminderNotes] = useState(Boolean(draft.notes));
  const [speakingReminderText, setSpeakingReminderText] = useState(draft.speakingReminderText ?? "");
  const [nudgeEveryTenMinutesUntilDone, setNudgeEveryTenMinutesUntilDone] = useState(
    draft.nudgeEveryTenMinutesUntilDone ?? false
  );
  const [notifyNudgerIfNotDone, setNotifyNudgerIfNotDone] = useState(draft.notifyNudgerIfNotDone ?? false);
  const [homeWhere, setHomeWhere] = useState<NudgeLocation | undefined>(draft.homeLocation);
  const [venueLocation, setVenueLocation] = useState<NudgeLocation | undefined>(draft.location);
  const [eventTravelMinutes, setEventTravelMinutes] = useState(draft.eventTravelMinutes ?? 60);
  const [eventReadyMinutes, setEventReadyMinutes] = useState(draft.eventReadyMinutes ?? 15);
  const [eventPrepSteps, setEventPrepSteps] = useState<EventPrepStep[]>(
    draft.eventPrepSteps?.length ? draft.eventPrepSteps : defaultEventPrepSteps
  );
  const [attachments, setAttachments] = useState<NudgeAttachment[]>(draft.attachments ?? []);
  const [guests, setGuests] = useState<AppointmentGuest[]>(draft.guests ?? []);
  const [syncToCalendar, setSyncToCalendar] = useState(
    draft.syncToCalendar ?? (draft.type === "appointment" || draft.type === "event")
  );
  const [calendarId, setCalendarId] = useState(draft.calendarId);
  const [calendarEventId, setCalendarEventId] = useState(draft.calendarEventId);
  const [notice, setNotice] = useState("");
  const listSuggestions = useMemo(
    () => (draft.type === "list" ? getListSuggestions(title, listItems) : null),
    [draft.type, title, listItems]
  );

  function buildSavedItem(status: NudgeItemStatus = draft.status): NudgeItem {
    return {
      ...draft,
      title: title.trim() || draft.title,
      status,
      createdBy: resolveItemCreator(draft),
      isLocked,
      updatedAt: new Date().toISOString(),
      dueDate:
        draft.type === "list"
          ? when.trim()
            ? resolveDateValue(draft.dueDate, when)
            : undefined
          : resolveDateValue(draft.dueDate, when),
      startDate:
        draft.type === "appointment" || draft.type === "event"
          ? resolveDateValue(draft.startDate, when, appointmentTime)
          : draft.type === "project" || draft.type === "occasion" || draft.type === "special_day"
            ? resolveDateValue(draft.startDate ?? draft.dueDate, when)
            : draft.startDate,
      reminderDate: resolveReminderDate(draft, reminder, reminderDate, reminderTime),
      location:
        draft.type === "event"
          ? venueLocation
          : where
            ? { label: where, address: where, latitude: draft.location?.latitude, longitude: draft.location?.longitude }
            : draft.location,
      homeLocation: draft.type === "event" ? homeWhere : draft.homeLocation,
      eventTravelMinutes: draft.type === "event" ? eventTravelMinutes : draft.eventTravelMinutes,
      eventReadyMinutes: draft.type === "event" ? eventReadyMinutes : draft.eventReadyMinutes,
      eventPrepSteps: draft.type === "event" ? eventPrepSteps : draft.eventPrepSteps,
      contactId: linkedContact?.id ?? draft.contactId,
      contactName: linkedContact?.name ?? draft.contactName,
      contactPhone: linkedContact?.phone ?? draft.contactPhone,
      contactEmail: linkedContact?.email ?? draft.contactEmail,
      notes: draft.type === "project" ? [projectGoal, notes].filter(Boolean).join("\n") : notes,
      voiceNoteUrl: voiceNoteUrl || draft.voiceNoteUrl,
      speakingReminderText: draft.type === "reminder" ? speakingReminderText.trim() || undefined : draft.speakingReminderText,
      nudgeEveryTenMinutesUntilDone:
        draft.type === "reminder" ? nudgeEveryTenMinutesUntilDone : draft.nudgeEveryTenMinutesUntilDone,
      notifyNudgerIfNotDone: draft.type === "reminder" ? notifyNudgerIfNotDone : draft.notifyNudgerIfNotDone,
      repeatRule: buildRepeatRule(draft, repeatOption, routineFrequency, customFrequencyText),
      listItems:
        draft.type === "list" ||
        draft.type === "routine" ||
        draft.type === "chore" ||
        draft.type === "task" ||
        draft.type === "subtask"
          ? listItems
          : draft.listItems,
      sharedWith: draft.type === "list" ? sharedWith : draft.sharedWith,
      needsCard: isOccasionLike(draft.type) ? needsCard : draft.needsCard,
      needsPresent: isOccasionLike(draft.type) ? needsPresent : draft.needsPresent,
      cardReminderAt:
        isOccasionLike(draft.type) && needsCard ? getReminderAt(cardReminderDate, cardReminderTime) : undefined,
      giftReminderAt:
        isOccasionLike(draft.type) && needsPresent ? getReminderAt(giftReminderDate, giftReminderTime) : undefined,
      attachments,
      guests: draft.type === "appointment" || draft.type === "event" ? guests : draft.guests,
      syncToCalendar:
        draft.type === "appointment" || draft.type === "event" ? syncToCalendar : draft.syncToCalendar,
      calendarId: draft.type === "appointment" || draft.type === "event" ? calendarId : draft.calendarId,
      calendarEventId:
        draft.type === "appointment" || draft.type === "event" ? calendarEventId : draft.calendarEventId,
      anchorPlannerItemId: draft.type === "list" ? anchorPlannerItemId : draft.anchorPlannerItemId,
      dueDaysBeforePlannerEvent:
        draft.type === "list" ? dueDaysBeforePlannerEvent : draft.dueDaysBeforePlannerEvent
    };
  }

  function renderDocumentsSection() {
    return (
      <DocumentAttachmentsPanel
        itemId={draft.id}
        attachments={attachments}
        onChange={setAttachments}
        editable={editable}
      />
    );
  }

  function renderPreReminderChips(kind: "appointment" | "event") {
    return (
      <PreReminderChips
        kind={kind}
        selected={appointmentReminders}
        onChange={setAppointmentReminders}
        customDate={customApptReminderDate}
        customTime={customApptReminderTime}
        onCustomDateChange={setCustomApptReminderDate}
        onCustomTimeChange={setCustomApptReminderTime}
      />
    );
  }


  function renderReadyPackOutboundLinks() {
    return (
      <>
        <HolidayTravelLinks
          sourcePackId={draft.sourcePackId}
          sourceTemplateId={draft.sourceTemplateId}
          title={title}
          notes={notes}
          locationLabel={where}
        />
        <AdhdDistractionLinks
          sourcePackId={draft.sourcePackId}
          sourceTemplateId={draft.sourceTemplateId}
          title={title}
          notes={notes}
        />
        <ReadyPackShopLinks
          sourcePackId={draft.sourcePackId}
          sourceTemplateId={draft.sourceTemplateId}
          title={title}
          notes={notes}
        />
      </>
    );
  }

  function renderPackProvenance() {
    return <PackProvenanceBanner sourcePackId={draft.sourcePackId} userEdited={draft.userEdited} />;
  }

  async function saveAndOpenWorld(status = draft.status) {
    if (!editable) {
      return;
    }
    let saved = buildSavedItem(status);

    if (draft.type === "note" && noteFollowUp === "Turn into task") {
      saved = { ...saved, type: "task" };
    } else if (draft.type === "note" && noteFollowUp === "Add reminder") {
      const reminder = createItem({
        type: "reminder",
        title: saved.title,
        notes: saved.notes,
        createdBy: saved.createdBy,
        parentId: saved.id,
        speakingReminderText: saved.notes || saved.title,
        nudgeEveryTenMinutesUntilDone: true
      });
      saveItem(saved);
      saveItem(reminder);
      navigation.navigate("ItemDetails", { draft: reminder });
      return;
    }

    if ((saved.type === "appointment" || saved.type === "event") && saved.syncToCalendar) {
      const result = await syncItemToPhoneCalendar(saved, calendarId);
      if (result.ok) {
        saved = {
          ...saved,
          calendarEventId: result.calendarEventId,
          calendarId: result.calendarId || calendarId,
          syncToCalendar: true
        };
        setCalendarEventId(result.calendarEventId);
        if (result.calendarId) {
          setCalendarId(result.calendarId);
        }
        setNotice(
          result.method === "calendar"
            ? `Linked to ${result.calendarLabel}.`
            : "Calendar file ready to save into your email calendar."
        );
      } else {
        setNotice(result.message);
      }
    } else if (
      (saved.type === "appointment" || saved.type === "event") &&
      !saved.syncToCalendar &&
      calendarEventId
    ) {
      await removeItemFromPhoneCalendar(calendarEventId);
      saved = { ...saved, calendarEventId: undefined };
      setCalendarEventId(undefined);
    }

    saveItem(saved);
    syncAppointmentRemindersFor(saved);
    navigation.navigate("Tabs", { screen: "Today" });
  }

  function syncAppointmentRemindersFor(saved: NudgeItem) {
    if (saved.type !== "appointment" && saved.type !== "event") {
      return;
    }
    const appointmentAt = appointmentStartAt(when, appointmentTime, saved.startDate);
    if (!appointmentAt) {
      return;
    }
    const { upsert, cancel } = syncAppointmentReminderChildren({
      parent: saved,
      appointmentAt,
      selected: appointmentReminders,
      existingChildren: getChildrenForParent(items, saved.id),
      customReminderIso: getReminderAt(customApptReminderDate, customApptReminderTime),
      actor: saved.createdBy
    });
    for (const child of upsert) {
      saveItem(child);
    }
    for (const child of cancel) {
      saveItem({ ...child, status: "cancelled", updatedAt: new Date().toISOString() });
    }
  }

  function finishItem(goToDoneScreen: boolean) {
    if (!editable) {
      return;
    }
    saveItem(buildSavedItem("done"));
    if (goToDoneScreen) {
      navigation.navigate("Done");
      return;
    }
    navigation.goBack();
  }

  function snoozeForLater() {
    if (!editable) {
      return;
    }
    Alert.alert("Later", "When should this come back? No penalty either way.", [
      { text: "Cancel", style: "cancel" },
      { text: "In 15 minutes", onPress: () => applySnooze(15) },
      { text: "In 1 hour", onPress: () => applySnooze(60) },
      { text: "Tomorrow morning", onPress: () => applySnooze("tomorrow") }
    ]);
  }

  function applySnooze(offset: 15 | 60 | "tomorrow") {
    const next = new Date();
    if (offset === "tomorrow") {
      next.setDate(next.getDate() + 1);
      next.setHours(9, 0, 0, 0);
    } else {
      next.setMinutes(next.getMinutes() + offset);
    }
    const iso = next.toISOString();
    saveItem({
      ...buildSavedItem("open"),
      dueDate: iso,
      reminderDate: iso
    });
    navigation.goBack();
  }

  function removeItem() {
    if (!editable) {
      return;
    }
    deleteNudgeItem(draft.id);
    navigation.goBack();
  }

  function applyTaskBreakdown(plan: TaskBreakdownPlan) {
    if (!editable) {
      return;
    }
    const start = new Date();
    const nextTitle = title.trim() || plan.label;
    const nextNotes = formatBreakdownNotes(plan);
    const nextListItems = buildBreakdownListItems(plan);
    setTitle(nextTitle);
    setNotes(nextNotes);
    setListItems(nextListItems);
    setNotice(`Gentle plan applied: ${plan.steps.length} steps with short breaks.`);

    const parentSnapshot = {
      ...buildSavedItem("open"),
      title: nextTitle,
      notes: nextNotes,
      listItems: nextListItems,
      energyLevel: "low" as const,
      estimatedEffort: "medium" as const,
      dueDate: new Date(start.getTime() + plan.totalMinutes * 60_000).toISOString()
    };

    const schedule = buildStepReminderSchedule(plan, start);
    const children = schedule.map((step) =>
      createItem({
        type: "reminder",
        title: step.title,
        parentId: draft.id,
        createdBy: parentSnapshot.createdBy,
        reminderDate: step.at.toISOString(),
        speakingReminderText: step.speakingReminderText,
        notes: "Gentle next-step cue. Snooze or skip anytime."
      })
    );

    saveItem({
      ...parentSnapshot,
      children: [...new Set([...(parentSnapshot.children ?? []), ...children.map((child) => child.id)])]
    });
    for (const child of children) {
      saveItem(child);
    }
  }

  function askForHelp() {
    navigation.navigate("Help");
  }

  function renderStepRemindersCard() {
    const stepReminders = getChildrenForParent(items, draft.id).filter(
      (child) => child.type === "reminder" && child.status !== "done" && child.status !== "cancelled"
    );
    if (!stepReminders.length) {
      return null;
    }
    return (
      <SoftCard>
        <AppText variant="heading">Step reminders</AppText>
        <AppText variant="muted">Gentle cues to start the next small step. Snooze or skip anytime.</AppText>
        {stepReminders.map((child) => (
          <Pressable
            key={child.id}
            accessibilityRole="button"
            accessibilityLabel={`Open step reminder ${child.title}`}
            onPress={() => navigation.navigate("ItemDetails", { draft: child })}
            style={styles.stepReminderRow}
          >
            <AppText style={styles.stepReminderTitle}>{child.title}</AppText>
            {child.reminderDate ? (
              <AppText variant="caption">
                {formatDateInput(new Date(child.reminderDate))} · {formatTimeInput(new Date(child.reminderDate))}
              </AppText>
            ) : null}
          </Pressable>
        ))}
      </SoftCard>
    );
  }

  function persistListItems(next: typeof listItems) {
    setListItems(next);
    if (editable) {
      saveItem({ ...buildSavedItem(), listItems: next });
    }
  }

  function toggleListItemDone(itemId: string) {
    const next = listItems.map((item) =>
      item.id === itemId ? { ...item, status: item.status === "done" ? ("open" as const) : ("done" as const) } : item
    );
    persistListItems(next);
  }

  function renderItemOptions(onSave: () => void) {
    return (
      <NudgeFlowActions
        editable={editable}
        itemTitle={title}
        onSave={onSave}
        onSorted={() => finishItem(true)}
        onLater={snoozeForLater}
        onAskHelp={askForHelp}
        onRemove={removeItem}
      />
    );
  }

  function openWhatHelpsTarget(rowTitle: string) {
    const packId = draft.sourcePackId;
    const templateItemIds = packId ? installState.installed[packId]?.templateItemIds : undefined;
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const resolved = resolveWhatHelpsItemId(packId, rowTitle, templateItemIds, itemsById);
    if (resolved.restOutcome) {
      setNotice("Rest is a valid choice. Nothing else needed right now.");
      return;
    }
    if (!resolved.itemId) {
      setNotice("That tool is not installed yet. Re-open ReadyPacks and update this pack if needed.");
      return;
    }
    const target = items.find((item) => item.id === resolved.itemId);
    if (!target) {
      setNotice("Could not find that tool just now. Try Nudges → Ready 4, or open ReadyPacks from Menu.");
      return;
    }
    navigation.navigate("ItemDetails", { draft: target });
  }

  function renderChecklistCard(heading = "Steps") {
    if (!listItems.length) {
      return null;
    }
    const doneCount = listItems.filter((item) => item.status === "done").length;
    const triageMode = isWhatHelpsTemplate(draft.sourceTemplateId);
    return (
      <SoftCard>
        <AppText variant="heading">{heading}</AppText>
        <AppText variant="muted">
          {triageMode
            ? `${doneCount}/${listItems.length} noted · pick one, then open that tool`
            : `${doneCount}/${listItems.length} done · tick as you go — saves automatically`}
        </AppText>
        {listItems.map((item) => {
          const canOpen =
            triageMode &&
            resolveWhatHelpsItemId(
              draft.sourcePackId,
              item.title,
              draft.sourcePackId ? installState.installed[draft.sourcePackId]?.templateItemIds : undefined
            ).itemId;
          const isRest =
            triageMode &&
            resolveWhatHelpsItemId(
              draft.sourcePackId,
              item.title,
              draft.sourcePackId ? installState.installed[draft.sourcePackId]?.templateItemIds : undefined
            ).restOutcome;
          return (
            <View key={item.id} style={styles.checklistRowWrap}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.status === "done" }}
                onPress={() => toggleListItemDone(item.id)}
                style={styles.checklistRow}
              >
                <View style={[styles.checklistBox, item.status === "done" && styles.checklistBoxDone]}>
                  {item.status === "done" ? (
                    <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                  ) : null}
                </View>
                <AppText style={item.status === "done" ? styles.checklistDone : undefined}>{item.title}</AppText>
              </Pressable>
              {triageMode && (canOpen || isRest) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isRest ? "Rest is enough" : `Open tool for ${item.title}`}
                  onPress={() => openWhatHelpsTarget(item.title)}
                  style={styles.openToolBtn}
                >
                  <AppText style={styles.openToolLabel}>{isRest ? "Rest ok" : "Open"}</AppText>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </SoftCard>
    );
  }

  const formProps = {
    activeProfile,
    anchorPlannerItemId,
    applyTaskBreakdown,
    appointmentTime,
    attachments,
    budget,
    buildSavedItem,
    calendarId,
    cardReminderDate,
    cardReminderTime,
    customFrequencyText,
    draft,
    dueDaysBeforePlannerEvent,
    earn,
    editable,
    eventPrepSteps,
    eventReadyMinutes,
    eventTravelMinutes,
    forWhat,
    giftIdeas,
    giftReminderDate,
    giftReminderTime,
    guests,
    homeWhere,
    installState,
    items,
    linkedContact,
    linkedParent,
    listItems,
    ls,
    listSuggestions,
    myCrewMembers,
    navigation,
    needsCard,
    needsPresent,
    newGiftIdea,
    newListItem,
    noteFollowUp,
    notes,
    notice,
    notificationOption,
    notifyNudgerIfNotDone,
    nudgeEveryTenMinutesUntilDone,
    openWhatHelpsTarget,
    persistListItems,
    plannerState,
    plans,
    projectGoal,
    reminder,
    reminderDate,
    reminderTime,
    renderChecklistCard,
    renderDocumentsSection,
    renderItemOptions,
    renderPackProvenance,
    renderPreReminderChips,
    renderReadyPackOutboundLinks,
    renderStepRemindersCard,
    repeatOption,
    repeatsYearly,
    routineFrequency,
    routineTime,
    saveAndOpenWorld,
    saveItem,
    selectedReminder,
    selectedWhen,
    setAnchorPlannerItemId,
    setAppointmentTime,
    setBudget,
    setCalendarId,
    setCardReminderDate,
    setCardReminderTime,
    setCustomFrequencyText,
    setEventPrepSteps,
    setEventReadyMinutes,
    setEventTravelMinutes,
    setForWhat,
    setGiftIdeas,
    setGiftReminderDate,
    setGiftReminderTime,
    setGuests,
    setHomeWhere,
    setLinkedContact,
    setLinkedParent,
    setListItems,
    setNeedsCard,
    setNeedsPresent,
    setNewGiftIdea,
    setNewListItem,
    setNoteFollowUp,
    setNotes,
    setNotice,
    setNotificationOption,
    setNotifyNudgerIfNotDone,
    setNudgeEveryTenMinutesUntilDone,
    setPlans,
    setProjectGoal,
    setReminder,
    setReminderDate,
    setReminderTime,
    setRepeatOption,
    setRepeatsYearly,
    setRoutineFrequency,
    setRoutineTime,
    setSelectedReminder,
    setSelectedWhen,
    setShareOpen,
    setSharedWith,
    setShowReminderContact,
    setShowReminderNotes,
    setSpeakingReminderText,
    setSpecialDayReminders,
    setSyncToCalendar,
    setTitle,
    setTravelTime,
    setVenueLocation,
    setVoiceListInput,
    setVoiceNoteUrl,
    setWhen,
    setWhere,
    shareOpen,
    sharedWith,
    showReminderContact,
    showReminderNotes,
    speakingReminderText,
    specialDayReminders,
    syncToCalendar,
    title,
    toggleListItemDone,
    travelTime,
    updatePlannerItem,
    venueLocation,
    voiceNoteUrl,
    when,
    where
  };
  return <ItemTypeForms {...formProps} styles={styles} />;
}

const styles = StyleSheet.create({
  reminder: {
    gap: spacing.sm
  },
  checklistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    flex: 1
  },
  checklistRowWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs
  },
  openToolBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.secondary
  },
  openToolLabel: {
    color: colors.accent,
    fontWeight: "700",
    fontSize: 12
  },
  checklistBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card
  },
  checklistBoxDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary
  },
  checklistDone: {
    textDecorationLine: "line-through",
    color: colors.mutedText
  },
  stepReminderRow: {
    gap: 2,
    paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight
  },
  stepReminderTitle: {
    color: colors.primaryDark,
    fontWeight: "600"
  },
  section: {
    gap: spacing.xs
  },
  projectAddRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingTop: spacing.sm
  },
  projectTypeChip: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  projectChildRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  linkedContact: {
    gap: spacing.xs,
    paddingTop: spacing.sm
  },
  actions: {
    gap: spacing.sm
  },
  calendarPreview: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "stretch"
  },
  calendarTimeRail: {
    width: 64,
    alignItems: "center",
    justifyContent: "center"
  },
  calendarBlock: {
    flex: 1,
    borderRadius: 18,
    padding: spacing.md,
    backgroundColor: "rgba(156, 183, 154, 0.22)",
    gap: spacing.xs
  },
  listItemRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  checkbox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(49, 86, 63, 0.65)",
    alignItems: "center",
    justifyContent: "center"
  },
  checkboxDone: {
    backgroundColor: "rgba(156, 183, 154, 0.5)"
  },
  smallDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(49, 86, 63, 0.75)"
  },
  doneText: {
    opacity: 0.58,
    textDecorationLine: "line-through"
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.96 }]
  }
});

const ls = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  backBtn: {
    padding: spacing.xs
  },
  titleInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: "700",
    color: colors.text
  },
  saveBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center"
  },
  shareBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center"
  },
  shareBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3
  },
  shareBadgeText: {
    color: colors.onPrimary,
    fontSize: 10,
    fontWeight: "700"
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.96 }]
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden"
  },
  fill: {
    height: "100%",
    borderRadius: radii.pill,
    backgroundColor: colors.progress
  },
  addBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: 48,
    ...shadows.sm
  },
  addInput: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    paddingVertical: spacing.sm,
    maxHeight: 96,
    textAlignVertical: "center"
  },
  iconBtn: {
    padding: 4
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl
  },
  itemsCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 42,
    paddingHorizontal: spacing.xs,
    flex: 1
  },
  rowWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingRight: spacing.xs
  },
  openToolBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.secondary
  },
  openToolLabel: {
    color: colors.accent,
    fontWeight: "700",
    fontSize: 12
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  checkDone: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  itemLabel: {
    flex: 1,
    fontSize: 16,
    color: colors.text
  },
  itemDone: {
    opacity: 0.45,
    textDecorationLine: "line-through"
  },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm
  },
  dim: {
    color: colors.mutedText,
    fontWeight: "600"
  },
  dateBlock: {
    gap: spacing.xs
  },
  suggestBlock: {
    gap: spacing.xs
  },
  suggestHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  addAll: {
    color: colors.accent,
    fontWeight: "700"
  },
  suggestScroll: {
    gap: spacing.sm,
    paddingRight: spacing.sm
  },
  suggestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight
  },
  suggestLabel: {
    color: colors.text,
    fontWeight: "500"
  }
});
