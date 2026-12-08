import type {
  Budget,
  BudgetCategory,
  BudgetItem,
  BudgetState,
  OpeningBalance,
  SavingsGoal,
  SettledCashMovement
} from "../types/budget";
import { CORE_BUDGET_CATEGORY_SEEDS } from "./budgetDefaults";
import { migrateCommitmentLinks } from "./commitmentLinks";
import { createId } from "./budgetEngine";
import { parseCivilDate } from "./civilDate";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { getEncryptedItem, setEncryptedItem, StorageDecryptError } from "./encryptedStorage";

export const BUDGET_STATE_KEY = "nudge-me:budget-v1";

function nowIso() {
  return new Date().toISOString();
}

export function createDefaultBudgetState(at = nowIso()): BudgetState {
  const budgetId = createId("budget");
  const budget: Budget = {
    id: budgetId,
    name: "My money",
    type: "core",
    period: "monthly",
    currency: "GBP",
    readyPackId: null,
    createdAt: at,
    updatedAt: at
  };

  const categories: BudgetCategory[] = CORE_BUDGET_CATEGORY_SEEDS.map((seed) => ({
    id: createId("cat"),
    budgetId,
    name: seed.name,
    kind: seed.kind,
    isSystemCategory: true,
    sortOrder: seed.sortOrder,
    hidden: false,
    archived: false
  }));

  return {
    version: 1,
    trackActuals: false,
    period: "monthly",
    payday: null,
    budgets: [budget],
    categories,
    items: [],
    goals: [],
    commitmentLinks: [],
    openingBalance: null,
    settledMovements: [],
    relationshipVersion: 1,
    dismissedTips: [],
    createdAt: at,
    updatedAt: at
  };
}

function normalizeState(parsed: Partial<BudgetState> | null | undefined): BudgetState {
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.budgets) || !parsed.budgets.length) {
    throw new Error("budget-unreadable");
  }
  const next = migrateCommitmentLinks({
    version: 1,
    trackActuals: Boolean(parsed.trackActuals),
    period: parsed.period === "weekly" || parsed.period === "fortnightly" || parsed.period === "four_weekly"
      ? parsed.period
      : "monthly",
    payday: parsed.payday ?? null,
    budgets: parsed.budgets as Budget[],
    categories: Array.isArray(parsed.categories) ? (parsed.categories as BudgetCategory[]) : [],
    items: Array.isArray(parsed.items) ? (parsed.items as BudgetItem[]) : [],
    goals: Array.isArray(parsed.goals) ? (parsed.goals as SavingsGoal[]) : [],
    dismissedTips: Array.isArray(parsed.dismissedTips) ? parsed.dismissedTips.map(String) : [],
    commitmentLinks: Array.isArray(parsed.commitmentLinks) ? parsed.commitmentLinks : [],
    openingBalance: readOpening(parsed.openingBalance),
    settledMovements: readSettled(parsed.settledMovements),
    relationshipVersion: 1,
    createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : nowIso(),
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : nowIso()
  });
  return next;
}

function readOpening(value: unknown): OpeningBalance | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const amount = (value as OpeningBalance).amountMinor;
  const asOfDate = (value as OpeningBalance).asOfDate;
  if (typeof amount !== "number" || !Number.isInteger(amount) || !parseCivilDate(asOfDate)) {
    return null;
  }
  return { amountMinor: amount, asOfDate };
}

function readSettled(value: unknown): SettledCashMovement[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((row): row is SettledCashMovement => {
    if (!row || typeof row !== "object") {
      return false;
    }
    const movement = row as SettledCashMovement;
    return (
      typeof movement.id === "string" &&
      typeof movement.budgetItemId === "string" &&
      Boolean(parseCivilDate(movement.occurrenceDate)) &&
      typeof movement.amountMinor === "number" &&
      Number.isInteger(movement.amountMinor)
    );
  });
}

export async function loadBudgetState(): Promise<BudgetState> {
  const raw = await getEncryptedItem(BUDGET_STATE_KEY);
  if (!raw) {
    const stored = await AsyncStorage.getItem(BUDGET_STATE_KEY);
    if (stored?.startsWith("nmr1:")) {
      throw new StorageDecryptError(BUDGET_STATE_KEY);
    }
    const fresh = createDefaultBudgetState();
    await saveBudgetState(fresh);
    return fresh;
  }
  let parsed: Partial<BudgetState>;
  try {
    parsed = JSON.parse(raw) as Partial<BudgetState>;
  } catch {
    throw new Error("budget-unreadable");
  }
  return normalizeState(parsed);
}

export async function saveBudgetState(state: BudgetState) {
  const next = { ...state, updatedAt: nowIso() };
  await setEncryptedItem(BUDGET_STATE_KEY, JSON.stringify(next));
  return next;
}

export function touch(state: BudgetState): BudgetState {
  return { ...state, updatedAt: nowIso() };
}
