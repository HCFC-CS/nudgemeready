import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { DocumentAttachmentsPanel } from "../../components/DocumentAttachmentsPanel";
import { PreReminderChips } from "../../components/PreReminderChips";
import { Field, ToggleRow } from "../../components/FormControls";
import { FrequencyDropdown } from "../../components/FrequencyDropdown";
import { CalendarLinkCard } from "../../components/CalendarLinkCard";
import { DatePickerField } from "../../components/DatePickerField";
import { DateTimeFields } from "../../components/DateTimeFields";
import { EventPrepPlanner } from "../../components/EventPrepPlanner";
import { GuestsEditor } from "../../components/GuestsEditor";
import { ListPlannerDateLink } from "../../components/ListPlannerDateLink";
import { LocationFinderField } from "../../components/LocationFinderField";
import { TimePickerField } from "../../components/TimePickerField";
import { OccasionShoppingPrompts } from "../../components/OccasionShoppingPrompts";
import { HolidayTravelLinks } from "../../components/HolidayTravelLinks";
import { AdhdDistractionLinks } from "../../components/AdhdDistractionLinks";
import { ReadyPackShopLinks } from "../../components/ReadyPackShopLinks";
import { PackProvenanceBanner } from "../../components/PackProvenanceBanner";
import { NudgeFlowActions } from "../../components/NudgeFlowActions";
import { TaskBreakdownSuggestions } from "../../components/TaskBreakdownSuggestions";
import { MakeItSmallerCard } from "../../components/MakeItSmallerCard";
import { SpeakingReminderPlayer } from "../../components/SpeakingReminderPlayer";
import type { IoniconName } from "../../components/iconTypes";
import {
  CategoryChip,
  ContactLink,
  PageHeaderWithEdit,
  PrimaryButton,
  ReminderPicker,
  SecondaryButton,
  SoftCard,
  VoiceCaptureButton
} from "../../components/NudgeComponents";
import { ListShareSheet } from "../../components/ListShareSheet";
import { Screen } from "../../components/Screen";
import { AppText } from "../../components/Text";
import { VoiceFieldActions } from "../../components/VoiceFieldActions";
import type { MockContact } from "../../data/mockData";
import { ItemEditProvider, useItemEdit } from "../../hooks/useItemEdit";
import { useCrew } from "../../hooks/useCrew";
import { useNudgeItems } from "../../hooks/useNudgeItems";
import { useReady4Planner } from "../../hooks/useReady4Planner";
import { useReadyPacks } from "../../hooks/useReadyPacks";
import { useRewardBank } from "../../hooks/useRewardBank";
import { resolveItemCreator } from "../../services/itemPermissions";
import { getDefaultGiftIdeas } from "../../services/giftLinks";
import { getListSuggestions } from "../../services/listSuggestions";
import { getUnsharedMembers, shareListWithMember, unshareListWithMember } from "../../services/listSharing";
import { defaultEventPrepSteps } from "../../services/eventPrepTimeline";
import { getLocationLabel } from "../../services/placeSearch";
import { formatDateInput, formatTimeInput, getReminderAt, getReminderParts } from "../../services/reminderDates";
import { createItem, getChildrenForParent } from "../../services/nudgeItems";
import {
  buildBreakdownListItems,
  buildStepReminderSchedule,
  formatBreakdownNotes,
  type TaskBreakdownPlan
} from "../../services/taskBreakdowns";
import { isWhatHelpsTemplate, resolveWhatHelpsItemId } from "../../services/ready4WhatHelps";
import {
  appointmentStartAt,
  detectSelectedAppointmentReminders,
  syncAppointmentReminderChildren,
  type AppointmentReminderOption
} from "../../services/appointmentReminders";
import { getPlannerConfig } from "../../services/ready4PlannerConfigs";
import { removeItemFromPhoneCalendar, syncItemToPhoneCalendar } from "../../services/calendarSync";
import { formatNudgeTypeLabel } from "../../services/typeAccent";
import { colors, radii, shadows, spacing, taskTypeAccentColors } from "../../theme/theme";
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
} from "../../types/nudge";
import type { RootStackParamList } from "../../types/navigation";
import {
  getHeader,
  getFieldsForType,
  getTitleLabel,
  getContactSearchHint,
  formatTypeLabel,
  formatDateValue,
  parseVoiceListItem,
  addListItem,
  appendToNotes,
  capitalise,
  ROUTINE_FREQUENCY_OPTIONS
} from "./itemDetailsFormat";

type ItemTypeFormProps = Record<string, any>;

export function ItemTypeForms(props: ItemTypeFormProps) {
  const {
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
    styles,
    syncToCalendar,
    title,
    toggleListItemDone,
    travelTime,
    updatePlannerItem,
    venueLocation,
    voiceNoteUrl,
    when,
    where
  } = props;

  if (draft.type === "task" || draft.type === "subtask") {
    return (
      <Screen>
        <PageHeaderWithEdit title="Task" subtitle="One thing at a time — break it down if it feels big." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Title" value={title} onChangeText={setTitle} placeholder="Clean the kitchen" />
          <Field label="For what?" value={forWhat} onChangeText={setForWhat} placeholder="Optional context" />
          <View style={styles.section}>
            <AppText variant="small">When?</AppText>
            <View style={styles.chips}>
              {["Today", "Tomorrow", "This week", "Pick date"].map((option) => (
                <CategoryChip
                  key={option}
                  label={option}
                  selected={selectedWhen === option}
                  onPress={() => {
                    setSelectedWhen(option);
                    setWhen(option);
                  }}
                />
              ))}
            </View>
            {selectedWhen === "Pick date" ? (
              <DatePickerField label="Date" value={when} onChangeText={setWhen} placeholder="DD-MM-YYYY" />
            ) : null}
          </View>
          <Field label="Where?" value={where} onChangeText={setWhere} placeholder="Search place or enter manually" />
          <View style={styles.section}>
            <AppText variant="small">Contact</AppText>
            <AppText variant="muted">Link to contacts</AppText>
            <ContactLink
              searchHint={getContactSearchHint(title)}
              selectedContact={linkedContact}
              onSelect={(contact) => {
                setLinkedContact(contact);
                setWhere(contact.address ?? where);
              }}
              onRemove={() => setLinkedContact(undefined)}
            />
          </View>
          <View style={styles.section}>
            <AppText variant="small">Reminder</AppText>
            <View style={styles.chips}>
              {["No reminder", "Tomorrow", "Next week", "Custom"].map((option) => (
                <CategoryChip
                  key={option}
                  label={option}
                  selected={selectedReminder === option}
                  onPress={() => {
                    setSelectedReminder(option);
                    setReminder(option);
                  }}
                />
              ))}
            </View>
            {selectedReminder === "Custom" ? (
              <DatePickerField label="Reminder date" value={reminder} onChangeText={setReminder} placeholder="DD-MM-YYYY" />
            ) : null}
          </View>
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
        </SoftCard>
        <TaskBreakdownSuggestions title={title} onApply={applyTaskBreakdown} />
        <MakeItSmallerCard
          title={title}
          onEarnTinyStep={(stepTitle) => {
            const points = earn({
              difficulty: "normal",
              title: stepTitle,
              kind: "tiny_step",
              packId: draft.sourcePackId,
              sourceItemId: draft.id
            });
            setNotice(`Nice. “${stepTitle}” · +${points}`);
          }}
        />
        {renderChecklistCard("Small steps")}
        {renderStepRemindersCard()}
        <SoftCard>
          <AppText variant="heading">Useful extras</AppText>
          <VoiceCaptureButton
            placeholder="Say a note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
          {voiceNoteUrl ? <AppText variant="small">Voice note saved.</AppText> : null}
          {notice ? <AppText variant="small">{notice}</AppText> : null}
        </SoftCard>
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}
      </Screen>
    );
  }

  if (draft.type === "appointment") {
    return (
      <Screen>
        <PageHeaderWithEdit title="Appointment" subtitle="A time and place, held gently." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="What?" value={title} onChangeText={setTitle} placeholder="Dentist" />
          <DateTimeFields
            dateLabel="When?"
            timeLabel="Time?"
            date={when}
            onDateChange={setWhen}
            time={appointmentTime}
            onTimeChange={setAppointmentTime}
          />
          <Field label="Where?" value={where} onChangeText={setWhere} placeholder="Search place or enter manually" />
          <View style={styles.section}>
            <AppText variant="small">Contact</AppText>
            <ContactLink
              searchHint={getContactSearchHint(title)}
              selectedContact={linkedContact}
              onSelect={(contact) => {
                setLinkedContact(contact);
                setWhere(contact.address ?? where);
              }}
              onRemove={() => setLinkedContact(undefined)}
            />
          </View>
          <GuestsEditor
            guests={guests}
            onChange={setGuests}
            editable={editable}
            appointmentTitle={title || draft.title}
          />
          <CalendarLinkCard
            enabled={syncToCalendar}
            onEnabledChange={setSyncToCalendar}
            selectedCalendarId={calendarId}
            onSelectCalendar={setCalendarId}
            editable={editable}
          />
          <Field label="Travel time" value={travelTime} onChangeText={setTravelTime} placeholder="Optional" />
          {renderPreReminderChips("appointment")}
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
          <VoiceCaptureButton
            placeholder="Say an appointment note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
          {notice ? <AppText variant="small">{notice}</AppText> : null}
        </SoftCard>
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => void saveAndOpenWorld())}
        <View style={styles.actions}>
          <SecondaryButton onPress={() => void saveAndOpenWorld()}>Just keep it simple</SecondaryButton>
        </View>
      </Screen>
    );
  }

  if (draft.type === "project") {
    const projectChildren = getChildrenForParent(items, draft.id);
    const projectChildTypes: NudgeItemType[] = [
      "subtask",
      "task",
      "reminder",
      "routine",
      "chore",
      "list",
      "event",
      "occasion",
      "note"
    ];

    function buildProjectChildDraft(type: NudgeItemType): NudgeItem {
      const now = new Date().toISOString();
      return {
        id: `draft-${type}-${Date.now()}`,
        title: "",
        type,
        status: "open",
        parentId: draft.id,
        children: [],
        createdAt: now,
        updatedAt: now,
        attachments: [],
        listItems: [],
        progress: 0,
        notes: `For project: ${title || draft.title}`
      };
    }

    return (
      <Screen>
        <PageHeaderWithEdit title="Project" subtitle="Big things, broken down." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Project title" value={title} onChangeText={setTitle} placeholder="Kitchen Refresh" />
          <Field label="Goal" value={projectGoal} onChangeText={setProjectGoal} multiline placeholder="What would feel good to move forward?" />
          <DatePickerField label="Target date" value={when} onChangeText={setWhen} placeholder="DD-MM-YYYY" />
          <View style={styles.section}>
            <AppText variant="small">Linked contact</AppText>
            <ContactLink
              searchHint={getContactSearchHint(title)}
              selectedContact={linkedContact}
              onSelect={setLinkedContact}
              onRemove={() => setLinkedContact(undefined)}
            />
          </View>
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Anything useful" />
          <VoiceCaptureButton
            placeholder="Say a project note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) =>
              appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)
            }
          />
        </SoftCard>
        <SoftCard>
          <AppText variant="heading">Add to this project</AppText>
          <AppText variant="muted">Any nudge type can be a step under this project.</AppText>
          <View style={styles.projectAddRow}>
            {projectChildTypes.map((type) => (
              <Pressable
                key={type}
                accessibilityRole="button"
                accessibilityLabel={`Add ${formatNudgeTypeLabel(type)}`}
                accessibilityState={{ disabled: !editable }}
                disabled={!editable}
                onPress={() => navigation.navigate("ItemDetails", { draft: buildProjectChildDraft(type) })}
                style={({ pressed }) => [
                  styles.projectTypeChip,
                  {
                    borderColor: `${taskTypeAccentColors[type] ?? colors.accent}55`,
                    backgroundColor: `${taskTypeAccentColors[type] ?? colors.accent}14`
                  },
                  pressed && styles.pressed
                ]}
              >
                <AppText
                  style={{
                    color: taskTypeAccentColors[type] ?? colors.accent,
                    fontWeight: "700",
                    fontSize: 13
                  }}
                >
                  {formatNudgeTypeLabel(type)}
                </AppText>
              </Pressable>
            ))}
          </View>
          {projectChildren.length ? (
            <View style={styles.section}>
              <AppText variant="small">Linked nudges ({projectChildren.length})</AppText>
              {projectChildren.map((child) => (
                <Pressable
                  key={child.id}
                  onPress={() => navigation.navigate("ItemDetails", { draft: child })}
                  style={styles.projectChildRow}
                >
                  <AppText style={{ flex: 1 }}>{child.title || "Untitled"}</AppText>
                  <AppText variant="caption">{formatNudgeTypeLabel(child.type)}</AppText>
                </Pressable>
              ))}
            </View>
          ) : (
            <AppText variant="muted">Nothing linked yet — pick a type above.</AppText>
          )}
        </SoftCard>
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}
        <SecondaryButton onPress={() => saveAndOpenWorld()}>Just keep it simple</SecondaryButton>
      </Screen>
    );
  }

  if (draft.type === "list") {
    const listDone = listItems.filter((li: { status: string }) => li.status === "done").length;
    const listTotal = listItems.length;
    const pct = listTotal ? Math.round((listDone / listTotal) * 100) : 0;
    const suggestions = listSuggestions;
    const shareableMembers = getUnsharedMembers(myCrewMembers, sharedWith);

    function addSuggestedItem(itemTitle: string) {
      addListItem(itemTitle, setListItems, () => undefined);
    }

    function addAllSuggestions() {
      if (!suggestions) return;
      setListItems((current: Array<{ title: string; id?: string; status?: string }>) => {
        const existing = new Set(current.map((item: { title: string }) => item.title.trim().toLowerCase()));
        const next = suggestions.items
          .filter((item: string) => !existing.has(item.trim().toLowerCase()))
          .map((item: string, index: number) => ({
            id: `${Date.now()}-${current.length + index}`,
            title: capitalise(item.trim()),
            status: "open" as const
          }));
        return [...current, ...next];
      });
    }

    return (
      <Screen>
        {/* Compact title row */}
        <View style={ls.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={ls.backBtn}
          >
            <Ionicons name="chevron-back" size={22} color={colors.accent} />
          </Pressable>
          <TextInput
            style={ls.titleInput}
            value={title}
            onChangeText={setTitle}
            placeholder="List name"
            placeholderTextColor={colors.mutedText}
          />
          <VoiceFieldActions value={title} onChangeText={setTitle} size={28} />
          {activeProfile.isSelf ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share this list"
              onPress={() => setShareOpen(true)}
              style={ls.shareBtn}
            >
              <Ionicons name={sharedWith.length ? "people" : "people-outline"} size={20} color={colors.accent} />
              {sharedWith.length > 0 ? (
                <View style={ls.shareBadge}>
                  <AppText variant="caption" style={ls.shareBadgeText}>{sharedWith.length}</AppText>
                </View>
              ) : null}
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save"
            onPress={() => saveAndOpenWorld()}
            style={({ pressed }) => [ls.saveBtn, pressed && ls.pressed]}
          >
            <Ionicons name="checkmark" size={20} color={colors.onPrimary} />
          </Pressable>
        </View>

        {/* Progress */}
        {listTotal > 0 && (
          <View style={ls.progressRow}>
            <AppText variant="caption" style={ls.dim}>{listDone}/{listTotal}</AppText>
            <View style={ls.track}><View style={[ls.fill, { width: `${pct}%` }]} /></View>
          </View>
        )}

        {/* Optional date so the list appears in order on Nudges (e.g. exam day) */}
        <View style={ls.dateBlock}>
          {draft.sourcePackId && getPlannerConfig(draft.sourcePackId) ? (
            <ListPlannerDateLink
              packId={draft.sourcePackId}
              packLabel={getPlannerConfig(draft.sourcePackId)?.title ?? "planner"}
              offsetDays={dueDaysBeforePlannerEvent}
              selectedPlannerItemId={anchorPlannerItemId}
              plannerItems={plannerState.items}
              onSelect={({ plannerItemId, dueDateIso }) => {
                setAnchorPlannerItemId(plannerItemId);
                setWhen(formatDateValue(dueDateIso));
                updatePlannerItem(plannerItemId, { nudgeItemId: draft.id });
              }}
              onClear={() => {
                setAnchorPlannerItemId(undefined);
              }}
            />
          ) : null}
          <DatePickerField
            label="Date"
            value={when}
            onChangeText={(value) => {
              setWhen(value);
              if (anchorPlannerItemId) {
                setAnchorPlannerItemId(undefined);
              }
            }}
            placeholder="DD-MM-YYYY"
          />
          <AppText variant="caption" style={ls.dim}>
            Optional — pick a planner event (like an exam), or type a date so this list shows in the right place on Nudges.
          </AppText>
        </View>

        {/* Add bar: text + voice — paste multi-line to add many items */}
        <View style={ls.addBar}>
          <TextInput
            style={ls.addInput}
            value={newListItem}
            onChangeText={(text) => {
              if (/\r?\n/.test(text)) {
                addListItem(text, setListItems, setNewListItem);
                return;
              }
              setNewListItem(text);
            }}
            placeholder="Add item… or paste a list"
            placeholderTextColor={colors.mutedText}
            returnKeyType="done"
            blurOnSubmit={false}
            multiline
            onSubmitEditing={() => addListItem(newListItem, setListItems, setNewListItem)}
          />
          <VoiceFieldActions value={newListItem} onChangeText={setNewListItem} size={28} />
          {newListItem.trim() ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add list item"
              onPress={() => addListItem(newListItem, setListItems, setNewListItem)}
              style={ls.iconBtn}
            >
              <Ionicons name="add-circle" size={26} color={colors.accent} />
            </Pressable>
          ) : null}
          <VoiceCaptureButton
            idleLabel=""
            placeholder="milk, eggs, bread"
            onCaptured={(capturedText, capturedVoiceNoteUrl) => {
              addListItem(
                capturedText
                  .split(/,|\band\b|\n/i)
                  .map((part) => parseVoiceListItem(part))
                  .join("\n"),
                setListItems,
                setVoiceListInput
              );
              setVoiceNoteUrl(capturedVoiceNoteUrl);
            }}
          />
        </View>

        {suggestions ? (
          <View style={ls.suggestBlock}>
            <View style={ls.suggestHeader}>
              <AppText variant="caption" style={ls.dim}>{suggestions.category}</AppText>
              <Pressable accessibilityRole="button" onPress={addAllSuggestions} hitSlop={8}>
                <AppText variant="caption" style={ls.addAll}>Add all</AppText>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ls.suggestScroll}>
              {suggestions.items.map((item: string) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => addSuggestedItem(item)}
                  style={({ pressed }) => [ls.suggestChip, pressed && ls.pressed]}
                >
                  <Ionicons name="add" size={14} color={colors.accent} />
                  <AppText variant="small" style={ls.suggestLabel}>{item}</AppText>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Items */}
        {listItems.length === 0 ? (
          <View style={ls.empty}>
            <Ionicons name="list-outline" size={28} color={colors.mutedText} />
            <AppText variant="muted">Type or speak to add items</AppText>
          </View>
        ) : (
          <View style={ls.itemsCard}>
            {listItems.map((item: { id: string; title: string; status: string }) => {
              const triageMode = isWhatHelpsTemplate(draft.sourceTemplateId);
              const resolved = triageMode
                ? resolveWhatHelpsItemId(
                    draft.sourcePackId,
                    item.title,
                    draft.sourcePackId
                      ? installState.installed[draft.sourcePackId]?.templateItemIds
                      : undefined
                  )
                : undefined;
              return (
                <View key={item.id} style={ls.rowWrap}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.status === "done" }}
                    style={ls.row}
                    onPress={() => toggleListItemDone(item.id)}
                  >
                    <View style={[ls.check, item.status === "done" && ls.checkDone]}>
                      {item.status === "done" && <Ionicons name="checkmark" size={14} color={colors.onPrimary} />}
                    </View>
                    <AppText style={[ls.itemLabel, item.status === "done" && ls.itemDone]} numberOfLines={2}>
                      {item.title}
                    </AppText>
                  </Pressable>
                  {triageMode && (resolved?.itemId || resolved?.restOutcome) ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={resolved.restOutcome ? "Rest is enough" : `Open tool for ${item.title}`}
                      onPress={() => openWhatHelpsTarget(item.title)}
                      style={ls.openToolBtn}
                    >
                      <AppText style={ls.openToolLabel}>{resolved.restOutcome ? "Rest ok" : "Open"}</AppText>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.title}`}
                    hitSlop={8}
                    onPress={() => {
                      const next = listItems.filter((c: { id: string }) => c.id !== item.id);
                      persistListItems(next);
                    }}
                  >
                    <Ionicons name="close" size={18} color={colors.mutedText} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {/* Bottom actions — minimal */}
        {listDone > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => persistListItems(listItems.filter((i: { status: string }) => i.status !== "done"))}
            style={({ pressed }) => [ls.clearBtn, pressed && ls.pressed]}
          >
            <Ionicons name="trash-outline" size={16} color={colors.mutedText} />
            <AppText variant="caption" style={ls.dim}>Clear completed</AppText>
          </Pressable>
        )}

        {notice ? (
          <AppText variant="small" style={{ paddingHorizontal: spacing.sm, color: colors.accent }}>
            {notice}
          </AppText>
        ) : null}

        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}

        {activeProfile.isSelf ? (
          <ListShareSheet
            visible={shareOpen}
            listTitle={title || "List"}
            sharedWith={sharedWith}
            availableMembers={shareableMembers}
            onClose={() => setShareOpen(false)}
            onShare={(member) => {
              const next = shareListWithMember(sharedWith, member);
              setSharedWith(next);
              if (editable) saveItem({ ...buildSavedItem(), sharedWith: next });
            }}
            onUnshare={(membershipId) => {
              const next = unshareListWithMember(sharedWith, membershipId);
              setSharedWith(next);
              if (editable) saveItem({ ...buildSavedItem(), sharedWith: next });
            }}
          />
        ) : null}
      </Screen>
    );
  }

  if (draft.type === "note") {
    return (
      <Screen>
        <PageHeaderWithEdit title="Note" subtitle="A place to put the thought down." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Title" value={title} onChangeText={setTitle} placeholder="Useful thought" />
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Anything useful" />
          <VoiceCaptureButton
            placeholder="Say the note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
          <View style={styles.section}>
            <AppText variant="small">Follow-up</AppText>
            <View style={styles.chips}>
              {["No follow-up", "Turn into task", "Add reminder"].map((option) => (
                <CategoryChip
                  key={option}
                  label={option}
                  selected={noteFollowUp === option}
                  onPress={() => setNoteFollowUp(option)}
                />
              ))}
            </View>
          </View>
        </SoftCard>
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => void saveAndOpenWorld())}
        <SecondaryButton onPress={() => void saveAndOpenWorld()}>Just keep it simple</SecondaryButton>
      </Screen>
    );
  }

  if (draft.type === "reminder") {
    const repeatOptions: Array<{ value: string; icon: IoniconName }> = [
      { value: "Never", icon: "close-circle-outline" },
      { value: "Daily", icon: "sunny-outline" },
      { value: "Weekly", icon: "calendar-outline" },
      { value: "Monthly", icon: "calendar-number-outline" },
      { value: "Yearly", icon: "refresh-outline" },
      { value: "Custom", icon: "options-outline" }
    ];
    const notifyOptions: Array<{ value: string; icon: IoniconName }> = [
      { value: "Push", icon: "notifications-outline" },
      { value: "Email", icon: "mail-outline" },
      { value: "Both", icon: "layers-outline" }
    ];

    return (
      <Screen>
        <View style={rs.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={rs.backBtn}
          >
            <Ionicons name="chevron-back" size={22} color={colors.accent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save reminder"
            onPress={() => saveAndOpenWorld()}
            style={({ pressed }) => [rs.saveBtn, pressed && rs.pressed]}
          >
            <Ionicons name="checkmark" size={20} color={colors.onPrimary} />
          </Pressable>
        </View>

        <View style={rs.hero}>
          <View style={rs.heroGlow} />
          <View style={rs.heroIcon}>
            <Ionicons name="notifications" size={28} color={colors.accent} />
          </View>
          <View style={rs.heroTitleRow}>
            <TextInput
              style={rs.heroTitle}
              value={title}
              onChangeText={setTitle}
              placeholder="Reminder"
              placeholderTextColor={colors.mutedText}
              multiline
            />
            <VoiceFieldActions value={title} onChangeText={setTitle} size={28} />
          </View>
        </View>

        <DateTimeFields
          layout="row"
          date={reminderDate}
          onDateChange={setReminderDate}
          time={reminderTime}
          onTimeChange={setReminderTime}
          datePlaceholder="DD-MM-YYYY"
          timePlaceholder="09:00"
        />

        <View style={rs.speakCard}>
          <View style={rs.speakQuote}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.accent} />
            <TextInput
              style={rs.speakInput}
              value={speakingReminderText}
              onChangeText={setSpeakingReminderText}
              placeholder="..."
              placeholderTextColor={colors.mutedText}
              multiline
            />
            <VoiceFieldActions
              value={speakingReminderText}
              onChangeText={setSpeakingReminderText}
              size={28}
            />
          </View>
          <View style={rs.speakActions}>
            <VoiceCaptureButton
              compact
              placeholder="..."
              onCaptured={(capturedText, capturedVoiceNoteUrl) => {
                setSpeakingReminderText(capturedText);
                setVoiceNoteUrl(capturedVoiceNoteUrl);
              }}
            />
            {speakingReminderText ? (
              <SpeakingReminderPlayer compact item={{ ...draft, speakingReminderText }} />
            ) : null}
          </View>
        </View>

        <View style={rs.tileRow}>
          <ReminderToggleTile
            icon="repeat-outline"
            label="10m"
            active={nudgeEveryTenMinutesUntilDone}
            onPress={() => setNudgeEveryTenMinutesUntilDone((value: boolean) => !value)}
          />
          <ReminderToggleTile
            icon="person-outline"
            label="Nudger"
            active={notifyNudgerIfNotDone}
            onPress={() => setNotifyNudgerIfNotDone((value: boolean) => !value)}
          />
          <ReminderToggleTile
            icon="person-circle-outline"
            label="Contact"
            active={showReminderContact || Boolean(linkedContact)}
            onPress={() => setShowReminderContact((value: boolean) => !value)}
          />
          <ReminderToggleTile
            icon="document-text-outline"
            label="Note"
            active={showReminderNotes || Boolean(notes.trim())}
            onPress={() => setShowReminderNotes((value: boolean) => !value)}
          />
        </View>

        <FrequencyDropdown
          label="Repeat"
          value={repeatOption}
          options={repeatOptions}
          onSelect={setRepeatOption}
          accessibilityLabel="Repeat"
        />
        {repeatOption === "Custom" ? (
          <Field
            label="Custom repeat"
            value={customFrequencyText}
            onChangeText={setCustomFrequencyText}
            placeholder="e.g. Every other Tuesday"
          />
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rs.optionScroll}>
          {notifyOptions.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={option.value}
              onPress={() => setNotificationOption(option.value)}
              style={[rs.optionTile, notificationOption === option.value && rs.optionTileActive]}
            >
              <Ionicons
                name={option.icon}
                size={20}
                color={notificationOption === option.value ? colors.accent : colors.mutedText}
              />
            </Pressable>
          ))}
        </ScrollView>

        {showReminderContact ? (
          <ContactLink
            searchHint={getContactSearchHint(title)}
            selectedContact={linkedContact}
            onSelect={setLinkedContact}
            onRemove={() => setLinkedContact(undefined)}
          />
        ) : null}

        {showReminderNotes ? (
          <View style={rs.notesWrap}>
            <View style={rs.notesHeader}>
              <VoiceFieldActions value={notes} onChangeText={setNotes} size={28} />
            </View>
            <TextInput
              style={rs.notesInput}
              value={notes}
              onChangeText={setNotes}
              placeholder="..."
              placeholderTextColor={colors.mutedText}
              multiline
            />
          </View>
        ) : null}

        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}
      </Screen>
    );
  }

  if (draft.type === "routine") {
    return (
      <Screen>
        <PageHeaderWithEdit title="Routine" subtitle="Pick this up again when it helps." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Routine title" value={title} onChangeText={setTitle} placeholder="Take vitamins" />
          <FrequencyDropdown
            label="Frequency"
            value={routineFrequency}
            options={ROUTINE_FREQUENCY_OPTIONS}
            onSelect={setRoutineFrequency}
          />
          {routineFrequency === "Custom" ? (
            <Field
              label="Custom frequency"
              value={customFrequencyText}
              onChangeText={setCustomFrequencyText}
              placeholder="e.g. Every other morning"
            />
          ) : null}
          <Field label="Time" value={routineTime} onChangeText={setRoutineTime} placeholder="Morning" />
          <View style={styles.section}>
            <AppText variant="small">Reminder</AppText>
            <View style={styles.chips}>
              {["No reminder", "At routine time", "10 mins before", "Custom"].map((option) => (
                <CategoryChip
                  key={option}
                  label={option}
                  selected={selectedReminder === option}
                  onPress={() => setSelectedReminder(option)}
                />
              ))}
            </View>
          </View>
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
          <VoiceCaptureButton
            placeholder="Say a routine note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
          <Field
            label="Linked task/list/project"
            value={linkedParent}
            onChangeText={setLinkedParent}
            placeholder="Optional"
          />
        </SoftCard>
        {renderChecklistCard("Routine steps")}
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}
        <View style={styles.actions}>
          <SecondaryButton onPress={() => saveAndOpenWorld("paused")}>Pause Routine</SecondaryButton>
        </View>
      </Screen>
    );
  }

  if (draft.type === "chore") {
    return (
      <Screen>
        <PageHeaderWithEdit
          title="Chore"
          subtitle="One house job at a time — break it into small steps if it feels big."
        />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Chore title" value={title} onChangeText={setTitle} placeholder="Clean the kitchen" />
          <FrequencyDropdown
            label="How often?"
            value={routineFrequency}
            options={ROUTINE_FREQUENCY_OPTIONS}
            onSelect={setRoutineFrequency}
          />
          {routineFrequency === "Custom" ? (
            <Field
              label="Custom frequency"
              value={customFrequencyText}
              onChangeText={setCustomFrequencyText}
              placeholder="e.g. Every Saturday morning"
            />
          ) : null}
          <Field label="When" value={routineTime} onChangeText={setRoutineTime} placeholder="Saturday morning" />
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
          <VoiceCaptureButton
            placeholder="Say a chore note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
          {notice ? <AppText variant="small">{notice}</AppText> : null}
        </SoftCard>
        <TaskBreakdownSuggestions title={title} onApply={applyTaskBreakdown} />
        {renderChecklistCard("Chore steps")}
        {renderStepRemindersCard()}
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}
      </Screen>
    );
  }

  if (draft.type === "event") {
    return (
      <Screen>
        <PageHeaderWithEdit title="Event" subtitle="Plan the journey and getting ready." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Event" value={title} onChangeText={setTitle} placeholder="Concert" />
          <DateTimeFields
            date={when}
            onDateChange={setWhen}
            time={appointmentTime}
            onTimeChange={setAppointmentTime}
            timePlaceholder="19:30"
          />
          <LocationFinderField
            label="Venue"
            value={venueLocation}
            onChange={setVenueLocation}
            placeholder="Search venue, e.g. AO Arena Manchester"
            showDirectionsOptions
          />
        </SoftCard>
        <SoftCard>
          <EventPrepPlanner
            eventDate={when}
            eventTime={appointmentTime}
            venue={getLocationLabel(venueLocation)}
            venueLocation={venueLocation}
            homeLocation={homeWhere}
            travelMinutes={eventTravelMinutes}
            readyMinutes={eventReadyMinutes}
            prepSteps={eventPrepSteps}
            onHomeLocationChange={setHomeWhere}
            onTravelMinutesChange={setEventTravelMinutes}
            onReadyMinutesChange={setEventReadyMinutes}
            onPrepStepsChange={setEventPrepSteps}
            editable={editable}
          />
        </SoftCard>
        <SoftCard>
          <View style={styles.section}>
            <AppText variant="small">Linked contacts</AppText>
            <ContactLink
              searchHint={getContactSearchHint(title)}
              selectedContact={linkedContact}
              onSelect={setLinkedContact}
              onRemove={() => setLinkedContact(undefined)}
            />
          </View>
          <GuestsEditor
            guests={guests}
            onChange={setGuests}
            editable={editable}
            appointmentTitle={title || draft.title}
          />
          <CalendarLinkCard
            enabled={syncToCalendar}
            onEnabledChange={setSyncToCalendar}
            selectedCalendarId={calendarId}
            onSelectCalendar={setCalendarId}
            editable={editable}
          />
          {renderPreReminderChips("event")}
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
          <VoiceCaptureButton
            placeholder="Say a note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
          {notice ? <AppText variant="small">{notice}</AppText> : null}
        </SoftCard>
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => void saveAndOpenWorld())}
      </Screen>
    );
  }

  if (draft.type === "occasion" || draft.type === "special_day") {
    return (
      <Screen>
        <PageHeaderWithEdit title="Occasion" subtitle="Birthdays, anniversaries and things worth remembering." />
        {renderPackProvenance()}
        <SoftCard>
          <Field label="Who or what?" value={title} onChangeText={setTitle} placeholder="Mum's Birthday" />
          <DatePickerField label="Date" value={when} onChangeText={setWhen} placeholder="DD-MM-YYYY" />
          <ToggleRow label="Repeats yearly" value={repeatsYearly} onValueChange={setRepeatsYearly} />
          <View style={styles.section}>
            <AppText variant="small">Gift ideas</AppText>
            <OccasionShoppingPrompts
              title={title}
              giftIdeas={giftIdeas}
              occasionDate={when}
              needsCard={needsCard}
              onNeedsCardChange={setNeedsCard}
              needsPresent={needsPresent}
              onNeedsPresentChange={setNeedsPresent}
              cardReminderDate={cardReminderDate}
              cardReminderTime={cardReminderTime}
              onCardReminderDateChange={setCardReminderDate}
              onCardReminderTimeChange={setCardReminderTime}
              giftReminderDate={giftReminderDate}
              giftReminderTime={giftReminderTime}
              onGiftReminderDateChange={setGiftReminderDate}
              onGiftReminderTimeChange={setGiftReminderTime}
            />
            {giftIdeas.map((idea: string) => (
              <View key={idea} style={styles.listItemRow}>
                <View style={styles.smallDot} />
                <AppText>{idea}</AppText>
              </View>
            ))}
            <Field label="Add gift idea" value={newGiftIdea} onChangeText={setNewGiftIdea} placeholder="Flowers" />
            <SecondaryButton
              onPress={() => {
                const nextIdea = newGiftIdea.trim();
                if (!nextIdea) {
                  return;
                }
                setGiftIdeas((current: string[]) => [...current, capitalise(nextIdea)]);
                setNewGiftIdea("");
              }}
            >
              Add gift idea
            </SecondaryButton>
          </View>
          <Field label="Plans" value={plans} onChangeText={setPlans} multiline placeholder="A meal, a call, a card..." />
          <Field label="Budget optional" value={budget} onChangeText={setBudget} placeholder="Optional" />
          <View style={styles.section}>
            <AppText variant="small">Linked contacts</AppText>
            <ContactLink
              searchHint={getContactSearchHint(title)}
              selectedContact={linkedContact}
              onSelect={setLinkedContact}
              onRemove={() => setLinkedContact(undefined)}
            />
          </View>
          <View style={styles.section}>
            <AppText variant="small">Reminder schedule</AppText>
            <View style={styles.chips}>
              {["1 month before", "2 weeks before", "1 week before", "1 day before", "Custom"].map((option) => (
                <CategoryChip
                  key={option}
                  label={option}
                  selected={specialDayReminders.includes(option)}
                  onPress={() =>
                    setSpecialDayReminders((current: string[]) =>
                      current.includes(option) ? current.filter((item: string) => item !== option) : [...current, option]
                    )
                  }
                />
              ))}
            </View>
          </View>
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
          <VoiceCaptureButton
            placeholder="Say a note..."
            onCaptured={(capturedText, capturedVoiceNoteUrl) => appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)}
          />
        </SoftCard>
        {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
        {renderItemOptions(() => saveAndOpenWorld())}
        <SecondaryButton onPress={() => saveAndOpenWorld()}>Just keep it simple</SecondaryButton>
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeaderWithEdit title={getHeader(draft.type)} subtitle="Add what helps. Leave the rest." />
        {renderPackProvenance()}
      <SoftCard>
        <AppText variant="small">Suggested type</AppText>
        <AppText variant="heading">{formatTypeLabel(draft.type)}</AppText>
      </SoftCard>
      <SoftCard>
        {getFieldsForType(draft.type).map((field) => {
          if (field === "title") {
            return <Field key={field} label={getTitleLabel(draft.type)} value={title} onChangeText={setTitle} />;
          }
          if (field === "when") {
            return (
              <DatePickerField key={field} label="When?" value={when} onChangeText={setWhen} placeholder="DD-MM-YYYY" />
            );
          }
          if (field === "where") {
            return <Field key={field} label="Where?" value={where} onChangeText={setWhere} placeholder="Optional" />;
          }
          if (field === "contact") {
            return (
              <ContactLink
                key={field}
                searchHint={getContactSearchHint(title)}
                selectedContact={linkedContact}
                onSelect={setLinkedContact}
                onRemove={() => setLinkedContact(undefined)}
              />
            );
          }
          if (field === "reminder") {
            return (
              <View key={field} style={styles.reminder}>
                <Field label="Reminder" value={reminder} onChangeText={setReminder} placeholder="Optional" />
                <ReminderPicker selected={reminder} onSelect={setReminder} />
              </View>
            );
          }
          return (
            <View key={field} style={styles.section}>
              <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Anything useful" />
              <VoiceCaptureButton
                placeholder="Say a note..."
                onCaptured={(capturedText, capturedVoiceNoteUrl) =>
                  appendToNotes(capturedText, setNotes, setVoiceNoteUrl, capturedVoiceNoteUrl)
                }
              />
            </View>
          );
        })}
      </SoftCard>
      {renderReadyPackOutboundLinks()}
        {renderDocumentsSection()}
      {renderItemOptions(() => saveAndOpenWorld())}
      <SecondaryButton onPress={() => saveAndOpenWorld()}>Just Keep It Simple</SecondaryButton>
    </Screen>
  );
  return null;
}

function ReminderToggleTile({
  icon,
  label,
  active,
  onPress
}: {
  icon: IoniconName;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[rs.toggleTile, active && rs.toggleTileActive]}
    >
      <Ionicons name={icon} size={20} color={active ? colors.accent : colors.mutedText} />
      <AppText variant="caption" style={[rs.toggleLabel, active && rs.toggleLabelActive]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const rs = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  backBtn: { padding: spacing.xs },
  saveBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center"
  },
  pressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
  hero: {
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: "hidden",
    ...shadows.md
  },
  heroGlow: {
    position: "absolute",
    top: -40,
    right: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primarySoft,
    opacity: 0.8
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${colors.accent}18`,
    alignItems: "center",
    justifyContent: "center"
  },
  heroTitleRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm
  },
  heroTitle: {
    flex: 1,
    fontSize: 24,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
    lineHeight: 30
  },
  whenRow: {
    flexDirection: "row",
    gap: spacing.sm
  },
  whenTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    ...shadows.sm
  },
  whenValue: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    paddingVertical: spacing.sm
  },
  speakCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.sm
  },
  speakQuote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm
  },
  speakInput: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    minHeight: 44,
    textAlignVertical: "top"
  },
  speakActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: spacing.sm
  },
  tileRow: {
    flexDirection: "row",
    gap: spacing.sm
  },
  toggleTile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: spacing.sm,
    minHeight: 64
  },
  toggleTileActive: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}12`
  },
  toggleLabel: {
    color: colors.mutedText,
    fontWeight: "600"
  },
  toggleLabelActive: {
    color: colors.accent
  },
  dropdown: {
    gap: spacing.xs
  },
  dropdownTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    ...shadows.sm
  },
  dropdownValue: {
    flex: 1,
    fontWeight: "600"
  },
  dropdownMenu: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: "hidden",
    ...shadows.sm
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44
  },
  dropdownItemActive: {
    backgroundColor: `${colors.accent}12`
  },
  dropdownItemTextActive: {
    color: colors.accent,
    fontWeight: "600"
  },
  optionScroll: {
    gap: spacing.sm,
    paddingRight: spacing.sm
  },
  optionTile: {
    width: 52,
    height: 52,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    gap: 2
  },
  optionTileActive: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}12`
  },
  notesWrap: {
    gap: spacing.xs
  },
  notesHeader: {
    alignItems: "flex-end"
  },
  notesInput: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.md,
    fontSize: 16,
    color: colors.text,
    minHeight: 64,
    textAlignVertical: "top"
  },
  doneBtn: {
    alignSelf: "center",
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.fab
  }
});

const ts = StyleSheet.create({
  optionsBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  optionsLabel: {
    color: colors.mutedText,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    fontSize: 9,
    flexShrink: 0
  },
  actionRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6
  },
  optionBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm
  },
  completeBtn: {
    backgroundColor: colors.accent
  },
  saveBtn: {
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.card
  },
  deleteBtn: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.card
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }]
  }
});

