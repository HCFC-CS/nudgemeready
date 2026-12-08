import { useNavigation, useRoute } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { DatePickerField } from "../components/DatePickerField";
import { Field } from "../components/FormControls";
import { PlannerItemCard } from "../components/PlannerItemCard";
import { PageHeader, PrimaryButton, SecondaryButton, SectionHeading, SoftCard } from "../components/NudgeComponents";
import { Screen } from "../components/Screen";
import { AppText } from "../components/Text";
import { useReady4Planner } from "../hooks/useReady4Planner";
import { useBudget } from "../hooks/useBudget";
import { useNudgeItems } from "../hooks/useNudgeItems";
import { activeItems, itemsForThisWeek, itemsForToday } from "../services/ready4PlannerEngine";
import { getPack } from "../data/readyPacks/catalogue";
import { useReadyPacks } from "../hooks/useReadyPacks";
import { getPlannerConfig } from "../services/ready4PlannerConfigs";
import { nextPackAction, packHonesty } from "../services/ready4PackExperience";
import { READY4_BUDGET_EXTENSIONS } from "../services/ready4BudgetExtensions";
import { formatDateInput } from "../services/reminderDates";
import { buildClassSave, classDateCaption } from "../services/classTimetable";
import { displayToCivil } from "../services/civilDate";
import { spacing } from "../theme/theme";
import type { PlannerItemType } from "../types/ready4Planner";

function NextPackAction({
  packId,
  record,
  nudges,
  onOpen,
  onAdd,
  onMoney
}: {
  packId: string;
  record: ReturnType<typeof useReadyPacks>["installState"]["installed"][string] | undefined;
  nudges: ReturnType<typeof useNudgeItems>["items"];
  onOpen: (itemId: string) => void;
  onAdd: (templateId: string) => void;
  onMoney: () => void;
}) {
  const pack = getPack(packId);
  if (!pack) {
    return null;
  }
  const navigation = useNavigation<any>();
  const action = nextPackAction(pack, record, nudges);
  return (
    <SoftCard style={styles.card}>
      <AppText variant="heading">Next</AppText>
      <PrimaryButton
        onPress={() => {
          if (action.kind === "open") {
            onOpen(action.itemId);
          } else if (action.kind === "add") {
            onAdd(action.templateId);
          } else if (action.kind === "money") {
            onMoney();
          }
        }}
        disabled={action.kind === "quiet"}
      >
        {action.label}
      </PrimaryButton>
      {packId === "ready4-study" ? (
        <SecondaryButton onPress={() => navigation.navigate("Tabs", { screen: "Focus" })}>
          Open Focus
        </SecondaryButton>
      ) : null}
    </SoftCard>
  );
}

function parseQuickDate(dateText: string): string | null {
  const match = dateText.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) {
    return null;
  }
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), 9, 0, 0, 0);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

export function PackPlannerScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const packId = route.params?.packId as string;
  const {
    isReady,
    state,
    setStatus,
    updateItem,
    linkNudge,
    addItem,
    addAssignmentBreakdown,
    installedConfigs
  } = useReady4Planner();
  const { ensureProjectBudgetFromExtension } = useBudget();
  const { items: nudges } = useNudgeItems();
  const { installState, addTemplate, saveEventDate } = useReadyPacks();

  const config = getPlannerConfig(packId);
  const isInstalled = installedConfigs.some((entry) => entry.packId === packId);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickDate, setQuickDate] = useState("");
  const [classStart, setClassStart] = useState("");
  const [classEnd, setClassEnd] = useState("");
  const [classRepeat, setClassRepeat] = useState(false);
  const [classUntil, setClassUntil] = useState("");
  const [classNotice, setClassNotice] = useState("");
  const [eventDateText, setEventDateText] = useState("");

  const packItems = useMemo(() => activeItems(state.items, packId), [state.items, packId]);
  const today = useMemo(() => itemsForToday(state.items, packId), [state.items, packId]);
  const week = useMemo(() => itemsForThisWeek(state.items, packId), [state.items, packId]);
  const nextBig = useMemo(() => {
    const upcoming = packItems
      .filter((item) => item.status !== "done")
      .filter((item) => item.dueAt || item.startAt)
      .sort((a, b) => (a.dueAt || a.startAt || "").localeCompare(b.dueAt || b.startAt || ""));
    return upcoming[0] ?? null;
  }, [packItems]);

  const sectionId = activeSectionId ?? config?.plannerSections[0]?.id ?? null;
  const sectionItems = packItems.filter((item) =>
    sectionId ? item.sectionId === sectionId || (!item.sectionId && sectionId === "custom") : true
  );

  const doneCount = packItems.filter((item) => item.status === "done").length;
  const openCount = packItems.filter((item) => item.status !== "done").length;

  function moveToTomorrow(itemId: string) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(15, 0, 0, 0);
    updateItem(itemId, { startAt: tomorrow.toISOString(), status: "moved" });
  }

  function addQuickInSection(titleOverride?: string) {
    const title = (titleOverride ?? quickTitle).trim();
    if (!title || !config) {
      return;
    }
    const section = config.plannerSections.find((entry) => entry.id === sectionId) ?? config.plannerSections[0];
    const type: PlannerItemType = section?.suggestedItemTypes[0] ?? "custom";
    let dueAt = parseQuickDate(quickDate);
    let timetable = null;
    if (section?.id === "classes") {
      const saved = buildClassSave({
        dateText: quickDate,
        startTime: classStart,
        endTime: classEnd,
        repeatWeekly: classRepeat,
        endDateText: classUntil
      });
      if (!saved.ok) {
        setClassNotice(saved.message);
        return;
      }
      dueAt = saved.dueAt;
      timetable = saved.timetable;
      setClassNotice(saved.note);
    }
    const item = addItem({
      ready4PackId: packId,
      sectionId: section?.id ?? null,
      type,
      title,
      dueAt,
      status: "planned",
      priority: type === "deadline" || /exam/i.test(title) ? "important" : "normal",
      bringList: [],
      crewMemberIds: [],
      archived: false,
      recurring: Boolean(timetable),
      timetable
    });
    if (dueAt) {
      linkNudge(item.id, item);
    }
    setQuickTitle("");
    setQuickDate("");
    setClassStart("");
    setClassEnd("");
    setClassUntil("");
  }

  function openPlannerItem(itemId: string) {
    const item = packItems.find((entry) => entry.id === itemId);
    if (!item) {
      return;
    }
    const linked = linkNudge(item.id, item);
    if (linked.draft) {
      navigation.navigate("ItemDetails", { draft: linked.draft });
      return;
    }
    const existing = nudges.find((entry) => entry.id === linked.nudgeDraftId || entry.id === item.nudgeItemId);
    if (existing) {
      navigation.navigate("ItemDetails", { draft: existing });
    }
  }

  function openBudget() {
    const extension = READY4_BUDGET_EXTENSIONS.find((entry) => entry.packId === packId);
    if (!extension) {
      navigation.navigate("Budget");
      return;
    }
    const budgetId = ensureProjectBudgetFromExtension(extension);
    navigation.navigate("BudgetProject", { budgetId });
  }

  if (!isReady) {
    return (
      <Screen showTabMenu={false}>
        <PageHeader title="Planner" showBack />
        <AppText variant="muted">Loading…</AppText>
      </Screen>
    );
  }

  if (!config) {
    return (
      <Screen showTabMenu={false}>
        <PageHeader title="Planner" showBack />
        <AppText variant="muted">This pack does not have a planner yet.</AppText>
      </Screen>
    );
  }

  if (!isInstalled) {
    return (
      <Screen showTabMenu={false}>
        <PageHeader title={config.title} showBack />
        <SoftCard style={styles.card}>
          <SectionHeading
            title="Install to use this planner"
            info={`Planner sections for ${config.title} only appear when the pack is installed.`}
          />
          <PrimaryButton onPress={() => navigation.navigate("ReadyPackPreview", { packId })}>
            Open pack
          </PrimaryButton>
        </SoftCard>
      </Screen>
    );
  }

  return (
    <Screen showTabMenu={false}>
      <PageHeader
        title={config.title}
        subtitle="Plan it once. See it where you need it."
        showBack
        helpText="Use sections for structure, or add freeform items in your own words. Dated items also appear on Nudges and Calendar."
      />
      {packHonesty(packId) ? <AppText variant="muted">{packHonesty(packId)}</AppText> : null}
      <NextPackAction
        packId={packId}
        record={installState.installed[packId]}
        nudges={nudges}
        onOpen={(itemId) => {
          const item = nudges.find((entry) => entry.id === itemId);
          if (item) {
            navigation.navigate("ItemDetails", { draft: item });
          }
        }}
        onAdd={async (templateId) => {
          const added = await addTemplate(packId, templateId);
          navigation.navigate("ItemDetails", { draft: added.item });
        }}
        onMoney={() => navigation.navigate("Budget")}
      />
      <SoftCard style={styles.card}>
        <AppText variant="heading">Event date</AppText>
        <AppText variant="muted">
          Optional. Unfinished preparation that follows this date will move. Dates you set by hand, and finished items, stay put.
        </AppText>
        <DatePickerField
          label="Event date"
          value={eventDateText}
          onChangeText={setEventDateText}
          placeholder="DD-MM-YYYY"
        />
        <SecondaryButton
          onPress={() => {
            const civil = displayToCivil(eventDateText);
            if (!civil) {
              return;
            }
            void saveEventDate(packId, civil);
          }}
        >
          Save event date
        </SecondaryButton>
      </SoftCard>

      <SecondaryButton onPress={() => navigation.navigate("PlannerQuickAdd", { packId })}>
        + Add something
      </SecondaryButton>
      <SoftCard style={styles.card}>
        <AppText variant="heading">At a glance</AppText>
        <AppText>Today: {today.length ? `${today.length} item${today.length === 1 ? "" : "s"}` : "clear"}</AppText>
        <AppText>
          This week: {week.length ? `${week.length} dated` : "nothing dated yet"}
        </AppText>
        <AppText>
          Next big thing: {nextBig ? nextBig.title : "Add something when you're ready"}
        </AppText>
        <AppText variant="muted">
          Progress: {doneCount} done · {openCount} still open
        </AppText>
      </SoftCard>

      <View style={styles.sectionTabs}>
        {config.supportsBudget ? (
          <SecondaryButton size="compact" onPress={openBudget}>
            Budget
          </SecondaryButton>
        ) : null}
        {config.supportsDocuments ? (
          <SecondaryButton size="compact" onPress={() => navigation.navigate("DocumentsHub")}>
            Documents
          </SecondaryButton>
        ) : null}
        {config.supportsCrew ? (
          <SecondaryButton size="compact" onPress={() => navigation.navigate("CrewHub")}>
            Crew
          </SecondaryButton>
        ) : null}
      </View>
      <SecondaryButton size="compact" onPress={() => navigation.navigate("PlannerHub")}>
        See combined Today / This week
      </SecondaryButton>

      <View style={styles.sectionTabs}>
        {config.plannerSections.map((section) => (
          <SecondaryButton
            key={section.id}
            size="compact"
            onPress={() => setActiveSectionId(section.id)}
          >
            {section.title}
          </SecondaryButton>
        ))}
      </View>

      {config.plannerSections
        .filter((section) => section.id === sectionId)
        .map((section) => (
          <SoftCard key={section.id} style={styles.card}>
            <SectionHeading title={section.title} info={section.subtitle} />

            <Field
              label="Quick add in this section"
              value={quickTitle}
              onChangeText={setQuickTitle}
              placeholder="Your wording — e.g. Biology exam"
            />
            <DatePickerField
              label="Date (optional)"
              value={quickDate}
              onChangeText={setQuickDate}
              placeholder="DD-MM-YYYY"
            />
            <AppText variant="caption" style={styles.dateHint}>
              Add a date for exams and deadlines so Night before / Exam day lists can link here.
            </AppText>
            {section.id === "classes" ? (
              <>
                <Field
                  label="Start time"
                  value={classStart}
                  onChangeText={setClassStart}
                  placeholder="09:00"
                />
                <Field label="End time" value={classEnd} onChangeText={setClassEnd} placeholder="10:00" />
                <AppText variant="caption">
                  09:00 and 10:00 are examples. They are saved only if you type them.
                </AppText>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: classRepeat }}
                  accessibilityLabel={classRepeat ? "Repeats weekly" : "Does not repeat"}
                  onPress={() => setClassRepeat((value) => !value)}
                  style={styles.repeatRow}
                >
                  <AppText>{classRepeat ? "Repeats weekly" : "Does not repeat"}</AppText>
                </Pressable>
                {classRepeat ? (
                  <DatePickerField
                    label="Repeat until"
                    value={classUntil}
                    onChangeText={setClassUntil}
                    placeholder="DD-MM-YYYY"
                  />
                ) : null}
                <AppText variant="caption">{classDateCaption(quickDate, classRepeat)}</AppText>
                {classNotice ? <AppText variant="muted">{classNotice}</AppText> : null}
              </>
            ) : null}
            <SecondaryButton size="compact" onPress={() => addQuickInSection()} disabled={!quickTitle.trim()}>
              Add here
            </SecondaryButton>

            {section.suggestedTitles?.length ? (
              <View style={styles.suggestRow}>
                {section.suggestedTitles.slice(0, 4).map((title) => (
                  <SecondaryButton
                    key={title}
                    size="compact"
                    onPress={() => {
                      setQuickTitle(title);
                      if (!quickDate.trim()) {
                        const inAWeek = new Date();
                        inAWeek.setDate(inAWeek.getDate() + 7);
                        setQuickDate(formatDateInput(inAWeek));
                      }
                    }}
                  >
                    {title}
                  </SecondaryButton>
                ))}
              </View>
            ) : null}

            {packId === "ready4-study" && section.id === "assignments" ? (
              <SecondaryButton
                size="compact"
                onPress={() => {
                  const parent = sectionItems.find((item) => item.type === "assignment") ?? sectionItems[0];
                  addAssignmentBreakdown(parent?.title ?? "Assignment", parent?.dueAt ?? null, packId);
                }}
              >
                Break assignment into steps
              </SecondaryButton>
            ) : null}

            {sectionItems.length === 0 ? (
              <AppText variant="muted">Nothing here yet. Add something in your own words.</AppText>
            ) : (
              sectionItems.map((item) => (
                <PlannerItemCard
                  key={item.id}
                  item={item}
                  onDone={() => {
                    setStatus(item.id, "done");
                    if (item.type === "milestone") {
                      // Soft celebration via status only — copy on card when done.
                    }
                  }}
                  onMove={() => moveToTomorrow(item.id)}
                  onNotNeeded={() => setStatus(item.id, "not_needed")}
                  onStart={() => navigation.navigate("Tabs", { screen: "Focus" })}
                  onLinkNudge={() => linkNudge(item.id)}
                  onOpen={() => openPlannerItem(item.id)}
                />
              ))
            )}
          </SoftCard>
        ))}

      {packId === "ready4-study" ? (
        <SoftCard style={styles.card}>
          <SectionHeading
            title="Revision rewards (optional)"
            info="Connect rewards yourself — nothing is automatic. Open Reward Bank when a session or topic feels worth celebrating."
          />
          <SecondaryButton size="compact" onPress={() => navigation.navigate("RewardBank")}>
            Open Reward Bank
          </SecondaryButton>
        </SoftCard>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
    marginTop: spacing.sm
  },
  sectionTabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.sm
  },
  suggestRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs
  },
  dateHint: {
    marginTop: -spacing.xs
  },
  repeatRow: {
    minHeight: 44,
    justifyContent: "center"
  }
});
