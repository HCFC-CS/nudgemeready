import { createContext, type PropsWithChildren, useContext, useEffect, useRef, useState } from "react";

import { cleanupAttachmentsForItem } from "../services/documentAttachments";
import { syncDailySummaryNotification } from "../services/dailySummary";
import { completeItem, deleteItem, updateItem, upsertNudgeItem } from "../services/nudgeItems";
import { applyParentEventDateChange } from "../services/eventSchedule";
import { loadNudgeItems, saveNudgeItems } from "../services/nudgeItemsStorage";
import {
  actorMayMutate,
  NUDGE_PERSIST_FAILED,
  preserveUneditableItems,
  reminderIdsIfCurrent,
  retainDuringBulkClear,
  itemsActorMayClear,
  type NudgeClearResult
} from "../services/nudgeItemSync";
import { markPackItemEdited } from "../services/readyPackInstall";
import {
  cancelSpeakingReminderNotifications,
  resyncTimedNudges,
  syncSpeakingReminderNotifications
} from "../services/speakingReminders";
import { useCrew } from "./useCrew";
import { useNudgeActor } from "./useNudgeActor";
import type { NudgeItem, NudgeItemStatus, NudgeItemType } from "../types/nudge";

type NudgeItemsContextValue = {
  items: NudgeItem[];
  isReady: boolean;
  loadError: string | null;
  clearLoadError: () => void;
  saveItem: (item: NudgeItem) => void;
  saveItemAndWait: (item: NudgeItem) => Promise<boolean>;
  replaceItems: (items: NudgeItem[]) => void;
  setItemStatus: (itemId: string, status: NudgeItemStatus) => void;
  completeNudgeItem: (itemId: string) => void;
  deleteNudgeItem: (itemId: string, options?: { keepFiles?: boolean }) => void;
  clearAllNudgeItems: () => Promise<NudgeClearResult>;
  clearCompletedNudgeItems: () => Promise<NudgeClearResult>;
  clearNudgeItemsByTypes: (types: NudgeItemType[]) => Promise<NudgeClearResult>;
};

const NudgeItemsContext = createContext<NudgeItemsContextValue | undefined>(undefined);

const CLOSED_STATUSES = new Set<NudgeItemStatus>(["done", "cancelled", "paused"]);

export function NudgeItemsProvider({ children }: PropsWithChildren) {
  const [items, setItems] = useState<NudgeItem[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const actor = useNudgeActor();
  const { reportNudgeDeleted } = useCrew();
  const itemsRef = useRef<NudgeItem[]>([]);
  const scheduleGen = useRef<Record<string, number>>({});
  const persistChain = useRef(Promise.resolve());
  const persistEnabled = useRef(false);

  function commit(next: NudgeItem[]) {
    persistEnabled.current = true;
    itemsRef.current = next;
    setItems(next);
  }

  function claimSchedule(itemId: string) {
    const next = (scheduleGen.current[itemId] ?? 0) + 1;
    scheduleGen.current[itemId] = next;
    return next;
  }

  function enqueuePersist() {
    const run = persistChain.current.then(async () => {
      await saveNudgeItems(itemsRef.current);
    });
    persistChain.current = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  function applyScheduleResult(itemId: string, ids: string[], generation: number) {
    if (scheduleGen.current[itemId] !== generation) {
      return;
    }
    commit(reminderIdsIfCurrent(itemsRef.current, itemId, ids, generation, scheduleGen.current[itemId] ?? 0));
  }

  async function scheduleSavedItem(item: NudgeItem, generation: number) {
    try {
      const ids = await syncSpeakingReminderNotifications(item);
      applyScheduleResult(item.id, ids, generation);
      if (scheduleGen.current[item.id] !== generation) {
        return;
      }
      await syncDailySummaryNotification(itemsRef.current);
    } catch {
      if (scheduleGen.current[item.id] === generation) {
        setLoadError("This nudge is saved, but the reminder could not be scheduled.");
      }
    }
  }

  useEffect(() => {
    let active = true;
    loadNudgeItems()
      .then((loaded) => {
        if (active) {
          itemsRef.current = loaded.items;
          setItems(loaded.items);
          setLoadError(loaded.error ?? null);
        }
      })
      .finally(() => {
        if (active) {
          setIsReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isReady || !persistEnabled.current) {
      return;
    }
    void enqueuePersist().catch(() => {
      setLoadError(NUDGE_PERSIST_FAILED);
    });
  }, [isReady, items]);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    let cancelled = false;
    const snapshot = itemsRef.current;
    const claimed = snapshot.map((item) => ({ id: item.id, generation: claimSchedule(item.id) }));
    void (async () => {
      try {
        const idsByItem = await resyncTimedNudges(snapshot);
        if (cancelled) {
          return;
        }
        let next = itemsRef.current;
        for (const entry of claimed) {
          const ids = idsByItem[entry.id];
          if (!ids) {
            continue;
          }
          next = reminderIdsIfCurrent(next, entry.id, ids, entry.generation, scheduleGen.current[entry.id] ?? 0);
        }
        if (next !== itemsRef.current) {
          commit(next);
        }
        if (!cancelled) {
          await syncDailySummaryNotification(itemsRef.current);
        }
      } catch {
        if (!cancelled) {
          setLoadError("Reminders could not be refreshed just now.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Reschedule once after load — later saves keep each nudge in sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  function stageItem(item: NudgeItem): NudgeItem | null {
    const existing = itemsRef.current.find((candidate) => candidate.id === item.id);
    if (!actorMayMutate(existing, actor)) {
      return null;
    }
    const nextItem =
      existing && (existing.sourcePackId || item.sourcePackId)
        ? markPackItemEdited(
            {
              ...item,
              sourcePackId: item.sourcePackId ?? existing.sourcePackId,
              sourceTemplateId: item.sourceTemplateId ?? existing.sourceTemplateId
            },
            existing
          )
        : item;
    const previousEvent = existing?.eventDate;
    let nextItems = upsertNudgeItem(itemsRef.current, nextItem);
    if (nextItem.eventDate && nextItem.eventDate !== previousEvent) {
      nextItems = applyParentEventDateChange(nextItems, nextItem.id, nextItem.eventDate, previousEvent);
    }
    commit(nextItems);
    const generation = claimSchedule(item.id);
    void scheduleSavedItem(nextItem, generation);
    return nextItem;
  }

  function saveItem(item: NudgeItem) {
    stageItem(item);
  }

  async function saveItemAndWait(item: NudgeItem): Promise<boolean> {
    const previous = itemsRef.current;
    const staged = stageItem(item);
    if (!staged) {
      return false;
    }
    try {
      await enqueuePersist();
      return true;
    } catch {
      claimSchedule(item.id);
      void cancelSpeakingReminderNotifications(staged);
      commit(previous);
      setLoadError(NUDGE_PERSIST_FAILED);
      return false;
    }
  }

  function replaceItems(next: NudgeItem[]) {
    commit(preserveUneditableItems(itemsRef.current, next, actor));
  }

  function setItemStatus(itemId: string, status: NudgeItemStatus) {
    const existing = itemsRef.current.find((candidate) => candidate.id === itemId);
    if (!existing || !actorMayMutate(existing, actor)) {
      return;
    }
    claimSchedule(itemId);
    if (CLOSED_STATUSES.has(status)) {
      commit(updateItem(itemsRef.current, itemId, { status, reminderNotificationIds: [] }));
      void cancelSpeakingReminderNotifications(existing);
      return;
    }
    commit(updateItem(itemsRef.current, itemId, { status }));
    if (status === "open" && existing.status !== "open") {
      const generation = claimSchedule(itemId);
      void scheduleSavedItem({ ...existing, status: "open" }, generation);
    }
  }

  function completeNudgeItem(itemId: string) {
    const existing = itemsRef.current.find((candidate) => candidate.id === itemId);
    if (!existing || !actorMayMutate(existing, actor)) {
      return;
    }
    claimSchedule(itemId);
    const completed = completeItem(itemsRef.current, itemId);
    commit(updateItem(completed, itemId, { reminderNotificationIds: [] }));
    void cancelSpeakingReminderNotifications(existing);
  }

  function deleteNudgeItem(itemId: string, options?: { keepFiles?: boolean }) {
    const existing = itemsRef.current.find((candidate) => candidate.id === itemId);
    if (!existing || !actorMayMutate(existing, actor)) {
      return;
    }
    claimSchedule(itemId);
    void cancelSpeakingReminderNotifications(existing);
    commit(deleteItem(itemsRef.current, itemId));
    if (!options?.keepFiles) {
      void cleanupAttachmentsForItem(itemId, existing.attachments);
    }
    reportNudgeDeleted(existing.title, actor.name || "Someone");
  }

  async function clearPlanned(planned: NudgeItem[]): Promise<NudgeClearResult> {
    for (const item of planned) {
      claimSchedule(item.id);
    }
    for (const item of planned) {
      try {
        await cancelSpeakingReminderNotifications(item);
      } catch {
        setLoadError("A reminder may still be scheduled. The list itself is updated.");
      }
      try {
        await cleanupAttachmentsForItem(item.id, item.attachments);
      } catch {
        setLoadError("A saved file for one nudge could not be removed.");
      }
    }
    const plannedIds = new Set(planned.map((item) => item.id));
    const next = retainDuringBulkClear(
      itemsRef.current,
      planned.map((item) => ({ id: item.id, updatedAt: item.updatedAt }))
    );
    commit(next);
    for (const item of next) {
      if (!plannedIds.has(item.id) || CLOSED_STATUSES.has(item.status)) {
        continue;
      }
      const generation = claimSchedule(item.id);
      void scheduleSavedItem(item, generation);
    }
    try {
      await enqueuePersist();
      return { removed: planned.length, saved: true };
    } catch {
      return { removed: planned.length, saved: false, message: NUDGE_PERSIST_FAILED };
    }
  }

  async function clearAllNudgeItems() {
    return clearPlanned(itemsActorMayClear(itemsRef.current, actor, () => true));
  }

  async function clearCompletedNudgeItems() {
    return clearPlanned(itemsActorMayClear(itemsRef.current, actor, (item) => item.status === "done"));
  }

  async function clearNudgeItemsByTypes(types: NudgeItemType[]) {
    const typeSet = new Set(types);
    return clearPlanned(itemsActorMayClear(itemsRef.current, actor, (item) => typeSet.has(item.type)));
  }

  return (
    <NudgeItemsContext.Provider
      value={{
        items,
        isReady,
        loadError,
        clearLoadError: () => setLoadError(null),
        saveItem,
        saveItemAndWait,
        replaceItems,
        setItemStatus,
        completeNudgeItem,
        deleteNudgeItem,
        clearAllNudgeItems,
        clearCompletedNudgeItems,
        clearNudgeItemsByTypes
      }}
    >
      {children}
    </NudgeItemsContext.Provider>
  );
}

export function useNudgeItems() {
  const context = useContext(NudgeItemsContext);
  if (!context) {
    throw new Error("useNudgeItems must be used inside NudgeItemsProvider");
  }
  return context;
}
