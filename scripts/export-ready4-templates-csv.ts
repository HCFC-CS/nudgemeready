/**
 * Export Ready 4 pack templates to CSV (Excel / Google Sheets).
 * Run: npx tsx scripts/export-ready4-templates-csv.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { ready4ContentPacks } from "../src/data/readyPacks/ready4/index";
import type { ReadyPack, ReadyPackTemplate } from "../src/types/readyPacks";

const OUT_DIR = join(process.cwd(), "exports", "ready4-templates-csv");

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function row(values: Array<string | number | boolean | undefined | null>): string {
  return values.map((v) => csvEscape(v == null ? "" : String(v))).join(",");
}

function checklistText(t: ReadyPackTemplate): string {
  return (t.listItems ?? []).map((i) => i.title).join(" | ");
}

function accessLabel(pack: ReadyPack): string {
  return pack.productId ? `paid:${pack.productId}` : "free";
}

const headers = [
  "pack_id",
  "pack_title",
  "pack_category",
  "pack_version",
  "pack_access",
  "pack_product_id",
  "pack_summary",
  "health_disclaimer",
  "template_id",
  "template_title",
  "template_type",
  "priority",
  "repeat",
  "due_in_days",
  "reminder_in_days",
  "notes",
  "speaking_reminder_text",
  "checklist_item_count",
  "checklist_items",
  "template_index"
];

function templateRows(pack: ReadyPack): string[] {
  return pack.content.templates.map((t, index) =>
    row([
      pack.id,
      pack.title,
      pack.category,
      pack.version,
      accessLabel(pack),
      pack.productId ?? "",
      pack.summary,
      pack.healthDisclaimer ?? "",
      t.id,
      t.title,
      t.type,
      t.priority ?? "",
      t.repeatRule?.frequency ?? "",
      t.dueInDays ?? "",
      t.reminderInDays ?? "",
      t.notes ?? "",
      t.speakingReminderText ?? "",
      t.listItems?.length ?? 0,
      checklistText(t),
      index + 1
    ])
  );
}

mkdirSync(OUT_DIR, { recursive: true });

const allRows: string[] = [row(headers)];
for (const pack of ready4ContentPacks) {
  const packRows = templateRows(pack);
  allRows.push(...packRows);

  const packFile = join(OUT_DIR, `${pack.id}.csv`);
  writeFileSync(packFile, `\uFEFF${[row(headers), ...packRows].join("\n")}\n`, "utf8");
  console.log("wrote", pack.id + ".csv", `(${packRows.length} templates)`);
}

const allFile = join(OUT_DIR, "ready4-all-templates.csv");
writeFileSync(allFile, `\uFEFF${allRows.join("\n")}\n`, "utf8");
console.log("wrote ready4-all-templates.csv", `(${allRows.length - 1} templates)`);
console.log("OUT_DIR", OUT_DIR);
