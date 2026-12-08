import type { BudgetCategoryKind, BudgetFrequency, BudgetItemType } from "../types/budget";
import type { NudgeItem } from "../types/nudge";
import type { InstalledPackRecord, ReadyPack, ReadyPackTemplate } from "../types/readyPacks";

export type CommitmentTemplate = {
  id: string;
  packId: string | null;
  label: string;
  defaultTitle: string;
  frequency: BudgetFrequency;
  categoryKind: BudgetCategoryKind;
  itemType: BudgetItemType;
  subjectPrompt?: string;
};

/** Available with no pack installed. */
export const CORE_COMMITMENT_TEMPLATES: CommitmentTemplate[] = [
  {
    id: "bill",
    packId: null,
    label: "Bill",
    defaultTitle: "Bill",
    frequency: "monthly",
    categoryKind: "bills",
    itemType: "expense"
  },
  {
    id: "subscription",
    packId: null,
    label: "Subscription",
    defaultTitle: "Subscription",
    frequency: "monthly",
    categoryKind: "bills",
    itemType: "expense"
  },
  {
    id: "renewal",
    packId: null,
    label: "Renewal",
    defaultTitle: "Renewal",
    frequency: "annually",
    categoryKind: "bills",
    itemType: "expense"
  },
  {
    id: "income",
    packId: null,
    label: "Money in",
    defaultTitle: "Money in",
    frequency: "monthly",
    categoryKind: "income",
    itemType: "income"
  }
];

const PACK_COMMITMENT_TEMPLATES: CommitmentTemplate[] = [
  vehicle("ready4-life-admin", "mot", "MOT", "MOT"),
  vehicle("ready4-life-admin", "vehicle-tax", "Vehicle tax", "Vehicle tax"),
  vehicle("ready4-life-admin", "service", "Servicing", "Vehicle service"),
  vehicle("ready4-life-admin", "insurance", "Vehicle insurance", "Vehicle insurance"),
  vehicle("ready4-finance", "mot", "MOT", "MOT"),
  vehicle("ready4-finance", "vehicle-tax", "Vehicle tax", "Vehicle tax"),
  vehicle("ready4-finance", "insurance", "Vehicle insurance", "Vehicle insurance"),
  {
    id: "household-service",
    packId: "ready4-home",
    label: "Household service",
    defaultTitle: "Household service",
    frequency: "annually",
    categoryKind: "home",
    itemType: "expense"
  },
  {
    id: "travel-booking",
    packId: "ready4-travel",
    label: "Travel booking",
    defaultTitle: "Travel booking",
    frequency: "one_off",
    categoryKind: "travel",
    itemType: "expense"
  },
  {
    id: "deposit",
    packId: "ready4-moving",
    label: "Deposit",
    defaultTitle: "Deposit",
    frequency: "one_off",
    categoryKind: "home",
    itemType: "expense"
  },
  {
    id: "remaining-balance",
    packId: "ready4-moving",
    label: "Remaining balance",
    defaultTitle: "Remaining balance",
    frequency: "one_off",
    categoryKind: "home",
    itemType: "expense"
  },
  {
    id: "wedding-payment",
    packId: "ready4-wedding",
    label: "Supplier payment",
    defaultTitle: "Supplier payment",
    frequency: "one_off",
    categoryKind: "other",
    itemType: "expense"
  },
  {
    id: "baby-cost",
    packId: "ready4-baby",
    label: "Baby cost",
    defaultTitle: "Baby cost",
    frequency: "one_off",
    categoryKind: "family",
    itemType: "expense"
  }
];

function vehicle(packId: string, id: string, label: string, title: string): CommitmentTemplate {
  return {
    id: `${packId}:${id}`,
    packId,
    label,
    defaultTitle: title,
    frequency: "annually",
    categoryKind: "travel",
    itemType: "expense",
    subjectPrompt: "Vehicle"
  };
}

export function commitmentTemplatesForPacks(installedPackIds: string[]): CommitmentTemplate[] {
  const installed = new Set(installedPackIds);
  return [
    ...CORE_COMMITMENT_TEMPLATES,
    ...PACK_COMMITMENT_TEMPLATES.filter((template) => template.packId && installed.has(template.packId))
  ];
}

export function starterTemplate(pack: ReadyPack): ReadyPackTemplate {
  return pack.content.templates.find((template) => template.id === "what-helps") ?? pack.content.templates[0];
}

export type PackNextAction =
  | { kind: "open"; itemId: string; label: string }
  | { kind: "add"; templateId: string; label: string }
  | { kind: "money"; label: string }
  | { kind: "quiet"; label: string };

export function nextPackAction(
  pack: ReadyPack,
  record: InstalledPackRecord | undefined,
  items: NudgeItem[]
): PackNextAction {
  if (!record) {
    return { kind: "quiet", label: "Install this Ready 4 pack when you want its ideas." };
  }
  if (pack.id === "ready4-finance") {
    return { kind: "money", label: "Open My money" };
  }
  const starter = starterTemplate(pack);
  const starterItem = items.find((item) => item.id === record.templateItemIds[starter.id] && item.status === "open");
  if (starterItem) {
    return { kind: "open", itemId: starterItem.id, label: `Continue: ${starterItem.title}` };
  }
  const pendingId = (record.pendingTemplateIds ?? []).find((id) => pack.content.templates.some((template) => template.id === id));
  const pending = pack.content.templates.find((template) => template.id === pendingId);
  if (pending) {
    return { kind: "add", templateId: pending.id, label: `Add ${pending.title}` };
  }
  return { kind: "quiet", label: "Nothing else is waiting in this pack." };
}

const HONESTY: Record<string, string> = {
  "ready4-medication": "Dates and notes only. Follow the instructions you were given. This does not suggest a dose or treatment.",
  "ready4-pets": "Treatment reminders follow what the vet told you. This does not suggest a dose.",
  "ready4-emergencies": "Preparation stays on this phone. This does not monitor alerts or contact emergency services.",
  "ready4-wellbeing": "Choose what helps. Nothing here has to be completed.",
  "ready4-digital-life": "This does not store passwords or run a backup.",
  "ready4-family": "People can be invited through Crew. Lists are not updated live on their phones.",
  "ready4-finance": "My money and the forecast use what you enter. There is no bank connection.",
  "ready4-wedding": "Guest replies stay on this phone. Email invites open your own mail app.",
  "ready4-baby": "Practical notes only. This does not give a feeding or medical schedule."
};

export function packHonesty(packId: string): string | null {
  return HONESTY[packId] ?? null;
}

export const AFFILIATE_FREE_PACKS = new Set(["ready4-medication", "ready4-emergencies"]);

export function packAllowsAffiliate(packId?: string, templateId?: string): boolean {
  if (!packId || AFFILIATE_FREE_PACKS.has(packId)) {
    return false;
  }
  if (templateId === "pet-medication") {
    return false;
  }
  return true;
}
