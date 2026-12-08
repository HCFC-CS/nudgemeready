import type {
  Budget,
  BudgetCategoryKind,
  BudgetFrequency,
  BudgetItem,
  BudgetItemType,
  BudgetState,
  SettledCashMovement
} from "../types/budget";
import type { CommitmentLink } from "../types/commitment";
import type { CostDraft, NudgeItem } from "../types/nudge";
import type { PlannerItem } from "../types/ready4Planner";
import { toCivilDate } from "./civilDate";

export type { CommitmentLink };

export type ResolvedCommitmentLink = {
  link: CommitmentLink;
  nudgeFound: boolean;
  budgetFound: boolean;
  plannerFound: boolean;
  missing: Array<"nudge" | "budget" | "planner">;
};

function linkId(seed: string) {
  return `link_${seed}`;
}

function nowIso(now = new Date()) {
  return now.toISOString();
}

export function emptyCommitmentFields(): Pick<
  BudgetState,
  "commitmentLinks" | "openingBalance" | "settledMovements" | "relationshipVersion"
> {
  return {
    relationshipVersion: 1,
    commitmentLinks: [],
    openingBalance: null,
    settledMovements: []
  };
}

function activePair(link: CommitmentLink, nudgeItemId: string | null, budgetItemId: string | null, plannerItemId: string | null) {
  return (
    !link.cancelledAt &&
    link.nudgeItemId === nudgeItemId &&
    link.budgetItemId === budgetItemId &&
    (plannerItemId == null || link.plannerItemId === plannerItemId)
  );
}

/**
 * Create links from reminder ids that already exist.
 * Does not copy dates, invent amounts, or read checklist text.
 */
export function migrateCommitmentLinks(state: BudgetState, now = new Date()): BudgetState {
  const links = [...(state.commitmentLinks ?? [])];
  let changed = links.length !== (state.commitmentLinks?.length ?? 0);
  const at = nowIso(now);

  for (const item of state.items) {
    if (!item.reminderItemId) {
      continue;
    }
    const exists = links.some((link) => activePair(link, item.reminderItemId ?? null, item.id, null));
    if (exists) {
      continue;
    }
    links.push({
      id: linkId(`${item.reminderItemId}_${item.id}`),
      nudgeItemId: item.reminderItemId,
      plannerItemId: null,
      budgetItemId: item.id,
      eventDateField: "eventDate",
      createdAt: at,
      updatedAt: at,
      cancelledAt: null
    });
    changed = true;
  }

  if (!changed && state.relationshipVersion === 1 && state.openingBalance !== undefined && state.settledMovements) {
    return state;
  }

  return {
    ...state,
    relationshipVersion: 1,
    commitmentLinks: links,
    openingBalance: state.openingBalance ?? null,
    settledMovements: state.settledMovements ?? []
  };
}

export function linkPlannerCommitment(
  state: BudgetState,
  planner: Pick<PlannerItem, "id" | "nudgeItemId" | "budgetItemId">,
  now = new Date()
): BudgetState {
  if (!planner.budgetItemId && !planner.nudgeItemId) {
    return migrateCommitmentLinks(state, now);
  }
  const base = migrateCommitmentLinks(state, now);
  const nudgeItemId = planner.nudgeItemId ?? null;
  const budgetItemId = planner.budgetItemId ?? null;
  const exists = (base.commitmentLinks ?? []).some(
    (link) => activePair(link, nudgeItemId, budgetItemId, planner.id) || (
      !link.cancelledAt &&
      link.plannerItemId === planner.id &&
      link.budgetItemId === budgetItemId &&
      link.nudgeItemId === nudgeItemId
    )
  );
  if (exists) {
    return base;
  }
  const at = nowIso(now);
  return {
    ...base,
    commitmentLinks: [
      ...(base.commitmentLinks ?? []),
      {
        id: linkId(`planner_${planner.id}_${budgetItemId ?? "none"}_${nudgeItemId ?? "none"}`),
        nudgeItemId,
        plannerItemId: planner.id,
        budgetItemId,
        eventDateField: "eventDate",
        createdAt: at,
        updatedAt: at,
        cancelledAt: null
      }
    ]
  };
}

export function resolveCommitmentLink(
  link: CommitmentLink,
  present: { nudgeIds: Set<string>; budgetIds: Set<string>; plannerIds: Set<string> }
): ResolvedCommitmentLink {
  const missing: ResolvedCommitmentLink["missing"] = [];
  const nudgeFound = !link.nudgeItemId || present.nudgeIds.has(link.nudgeItemId);
  const budgetFound = !link.budgetItemId || present.budgetIds.has(link.budgetItemId);
  const plannerFound = !link.plannerItemId || present.plannerIds.has(link.plannerItemId);
  if (link.nudgeItemId && !nudgeFound) {
    missing.push("nudge");
  }
  if (link.budgetItemId && !budgetFound) {
    missing.push("budget");
  }
  if (link.plannerItemId && !plannerFound) {
    missing.push("planner");
  }
  return { link, nudgeFound, budgetFound, plannerFound, missing };
}

function categoryForKind(state: BudgetState, budgetId: string, kind: BudgetCategoryKind): string | null {
  return state.categories.find((category) => category.budgetId === budgetId && category.kind === kind && !category.archived)?.id ?? null;
}

function coreBudget(state: BudgetState): Budget {
  const core = state.budgets.find((budget) => budget.type === "core");
  if (!core) {
    throw new Error("Core budget missing");
  }
  return core;
}

export type AddToMoneyInput = {
  state: BudgetState;
  nudge: NudgeItem;
  categoryKind?: BudgetCategoryKind;
  itemType?: BudgetItemType;
  now?: Date;
};

export type AddToMoneyResult = {
  state: BudgetState;
  nudge: NudgeItem;
  budgetItemId: string;
  created: boolean;
};

function paymentDate(draft: CostDraft | undefined): string | null {
  return draft?.paymentDate ? toCivilDate(draft.paymentDate) : null;
}

function expectedAmount(draft: CostDraft | undefined): number | null {
  if (!draft || draft.status === "unknown") {
    return null;
  }
  if (draft.amountMinor == null) {
    return null;
  }
  return draft.amountMinor;
}

/**
 * One money item per nudge. A second tap updates that item.
 * Payment date is the draft payment date, never the event date.
 * Settled payments are left as they are.
 */
export function addNudgeToMyMoney(input: AddToMoneyInput): AddToMoneyResult {
  const now = input.now ?? new Date();
  const state = migrateCommitmentLinks(input.state, now);
  const core = coreBudget(state);
  const draft = input.nudge.costDraft;
  const existing = (state.commitmentLinks ?? []).find(
    (link) => link.nudgeItemId === input.nudge.id && link.budgetItemId && !link.cancelledAt
  );
  const at = nowIso(now);
  const amount = expectedAmount(draft);
  const due = paymentDate(draft);
  const frequency: BudgetFrequency = draft?.frequency ?? "one_off";
  const itemType = input.itemType ?? draft?.itemType ?? "expense";

  if (existing?.budgetItemId) {
    const hasMoneyEdit = amount != null || Boolean(due);
    const items = state.items.map((item) => {
      if (item.id !== existing.budgetItemId) {
        return item;
      }
      const nextDue = due ?? item.dueDate;
      return {
        ...item,
        name: input.nudge.title.trim() || item.name,
        itemType,
        expectedAmountMinor: amount == null ? item.expectedAmountMinor : amount,
        frequency: hasMoneyEdit && draft?.frequency ? frequency : item.frequency,
        customInterval: hasMoneyEdit ? (draft?.customInterval ?? item.customInterval) : item.customInterval,
        dueDate: nextDue,
        nextDueDate: nextDue,
        endDate: draft?.endDate ?? item.endDate ?? null,
        reminderItemId: input.nudge.id,
        cancelledAt: null,
        updatedAt: at
      };
    });
    return {
      state: {
        ...state,
        items,
        commitmentLinks: (state.commitmentLinks ?? []).map((link) =>
          link.id === existing.id ? { ...link, updatedAt: at, cancelledAt: null } : link
        )
      },
      nudge: { ...input.nudge, costDraft: undefined },
      budgetItemId: existing.budgetItemId,
      created: false
    };
  }

  const budgetItemId = `item_${input.nudge.id}`;
  const item: BudgetItem = {
    id: budgetItemId,
    budgetId: core.id,
    categoryId: categoryForKind(state, core.id, input.categoryKind ?? "bills"),
    name: input.nudge.title.trim() || "Commitment",
    itemType,
    expectedAmountMinor: amount,
    actualAmountMinor: null,
    frequency,
    customInterval: draft?.customInterval ?? null,
    dueDate: due,
    nextDueDate: due,
    endDate: draft?.endDate ?? null,
    isSubscription: frequency !== "one_off" && /subscription/i.test(input.nudge.title),
    notes: null,
    readyPackId: input.nudge.sourcePackId ?? null,
    reminderItemId: input.nudge.id,
    goalId: null,
    archived: false,
    cancelledAt: null,
    actualPaidOn: null,
    createdAt: at,
    updatedAt: at
  };

  const link: CommitmentLink = {
    id: linkId(`${input.nudge.id}_${budgetItemId}`),
    nudgeItemId: input.nudge.id,
    plannerItemId: null,
    budgetItemId,
    eventDateField: "eventDate",
    createdAt: at,
    updatedAt: at,
    cancelledAt: null
  };

  return {
    state: {
      ...state,
      items: [...state.items, item],
      commitmentLinks: [...(state.commitmentLinks ?? []), link]
    },
    nudge: { ...input.nudge, costDraft: undefined },
    budgetItemId,
    created: true
  };
}

/** Stop future expected movements. Historical settled rows stay. */
export function cancelLinkedCommitment(state: BudgetState, nudgeItemId: string, now = new Date()): BudgetState {
  const at = nowIso(now);
  const links = state.commitmentLinks ?? [];
  const active = links.filter((link) => link.nudgeItemId === nudgeItemId && !link.cancelledAt);
  const budgetIds = new Set(active.map((link) => link.budgetItemId).filter((id): id is string => Boolean(id)));
  return {
    ...state,
    commitmentLinks: links.map((link) =>
      link.nudgeItemId === nudgeItemId && !link.cancelledAt ? { ...link, cancelledAt: at, updatedAt: at } : link
    ),
    items: state.items.map((item) => (budgetIds.has(item.id) ? { ...item, cancelledAt: at, updatedAt: at } : item))
  };
}

export function recordSettledMovement(
  state: BudgetState,
  input: {
    budgetItemId: string;
    occurrenceDate: string;
    amountMinor: number;
    direction: SettledCashMovement["direction"];
    paidOn?: string | null;
  },
  now = new Date()
): BudgetState {
  const occurrenceDate = toCivilDate(input.occurrenceDate);
  if (!occurrenceDate || !Number.isInteger(input.amountMinor)) {
    return state;
  }
  const existing = (state.settledMovements ?? []).find(
    (row) => row.budgetItemId === input.budgetItemId && row.occurrenceDate === occurrenceDate
  );
  if (existing) {
    return state;
  }
  const at = nowIso(now);
  const paidOn = input.paidOn ? toCivilDate(input.paidOn) : null;
  const row: SettledCashMovement = {
    id: `settled_${input.budgetItemId}_${occurrenceDate}`,
    budgetItemId: input.budgetItemId,
    occurrenceDate,
    amountMinor: input.amountMinor,
    direction: input.direction,
    settledAt: at,
    paidOn
  };
  return {
    ...state,
    settledMovements: [...(state.settledMovements ?? []), row],
    items: state.items.map((item) =>
      item.id === input.budgetItemId ? { ...item, actualAmountMinor: input.amountMinor, actualPaidOn: occurrenceDate, updatedAt: at } : item
    )
  };
}
