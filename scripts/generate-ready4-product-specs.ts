/**
 * Generates docs/product/ready4/* product specs from live Ready 4 pack modules.
 * Run: npx tsx scripts/generate-ready4-product-specs.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { ready4ContentPacks } from "../src/data/readyPacks/ready4/index";
import type { ReadyPack, ReadyPackTemplate } from "../src/types/readyPacks";

const OUT_DIR = join(process.cwd(), "docs", "product", "ready4");

const RELATED: Record<string, string[]> = {
  "ready4-study": ["Ready 4 Work", "Ready 4 Digital Life", "Ready 4 Wellbeing"],
  "ready4-home": ["Ready 4 Shopping", "Ready 4 Finance", "Ready 4 Family"],
  "ready4-finance": ["Ready 4 Life Admin", "Ready 4 Home", "Ready 4 Shopping"],
  "ready4-medication": ["Ready 4 Appointments", "Ready 4 Wellbeing", "Ready 4 Emergencies"],
  "ready4-work": ["Ready 4 Study", "Ready 4 Digital Life", "Ready 4 Finance"],
  "ready4-family": ["Ready 4 Home", "Ready 4 Shopping", "Ready 4 Study"],
  "ready4-travel": ["Ready 4 Appointments", "Ready 4 Finance", "Ready 4 Shopping"],
  "ready4-wellbeing": ["Ready 4 Medication", "Ready 4 Independence", "Ready 4 Emergencies"],
  "ready4-shopping": ["Ready 4 Home", "Ready 4 Family", "Ready 4 Finance"],
  "ready4-independence": ["Ready 4 Home", "Ready 4 Wellbeing", "Ready 4 Life Admin"],
  "ready4-appointments": ["Ready 4 Medication", "Ready 4 Travel", "Ready 4 Life Admin"],
  "ready4-pets": ["Ready 4 Appointments", "Ready 4 Shopping", "Ready 4 Family"],
  "ready4-digital-life": ["Ready 4 Finance", "Ready 4 Work", "Ready 4 Life Admin"],
  "ready4-life-admin": ["Ready 4 Finance", "Ready 4 Home", "Ready 4 Emergencies"],
  "ready4-emergencies": ["Ready 4 Medication", "Ready 4 Independence", "Ready 4 Life Admin"]
};

const PERFECT_FOR: Record<string, string[]> = {
  "ready4-study": ["Students", "Adult learners", "Exam seasons", "Anyone restarting after a slip"],
  "ready4-home": ["Busy households", "Young adults leaving home", "Shared homes", "Anyone wanting structure"],
  "ready4-finance": ["Solo adults", "Shared bills", "Anyone drowning in renewals"],
  "ready4-medication": ["Multi-dose routines", "Repeat prescriptions", "Appointment prep"],
  "ready4-work": ["Knowledge workers", "Hybrid days", "Overwhelm-prone planners"],
  "ready4-family": ["Parents", "Carers", "Shared households"],
  "ready4-travel": ["Holidays", "Visits", "Anyone who freezes before flying"],
  "ready4-wellbeing": ["Anyone rebuilding gentle habits", "Low-energy days"],
  "ready4-shopping": ["Weekly shops", "Meal planning", "Shared lists"],
  "ready4-independence": ["Leaving home", "Supported living", "Rebuilding routines"],
  "ready4-appointments": ["Clinics", "Interviews", "Any fixed-time visit"],
  "ready4-pets": ["Dog / cat / small animal homes", "Shared pet care"],
  "ready4-digital-life": ["Device overwhelm", "Subscription creep", "Backup anxiety"],
  "ready4-life-admin": ["Paperwork avoiders", "Car owners", "Anyone with “one day” piles"],
  "ready4-emergencies": ["Households wanting a calm plan", "Carers", "Independent living"]
};

function slugFile(id: string): string {
  return id.replace(/^ready4-/, "");
}

function formatTemplate(t: ReadyPackTemplate): string {
  const bits = [`**Type:** \`${t.type}\``];
  if (t.priority) bits.push(`**Priority:** ${t.priority}`);
  if (t.repeatRule?.frequency) bits.push(`**Repeat:** ${t.repeatRule.frequency}`);
  if (typeof t.dueInDays === "number") bits.push(`**Due in:** ${t.dueInDays} day(s) from install`);
  if (typeof t.reminderInDays === "number") bits.push(`**Reminder in:** ${t.reminderInDays} day(s)`);
  const lines = [
    `### ${t.title}`,
    "",
    `- **Template id:** \`${t.id}\``,
    ...bits.map((b) => `- ${b}`)
  ];
  if (t.notes) lines.push(`- **Notes:** ${t.notes}`);
  if (t.speakingReminderText) lines.push(`- **Speaking text:** ${t.speakingReminderText}`);
  if (t.listItems?.length) {
    lines.push("- **Checklist:**");
    for (const item of t.listItems) {
      lines.push(`  - ${item.title}`);
    }
  }
  return lines.join("\n");
}

function editionPriceNote(pack: ReadyPack): string {
  if (!pack.productId) {
    return "**Free** — included with the app (no `productId`).";
  }
  return [
    `**Paid catalogue SKU:** \`${pack.productId}\``,
    "",
    "Edition 1 commercial list price (when IAP live): typically ~£4.99 individual / included in Premium or bundles.",
    "TestFlight with empty RevenueCat keys: installs without charge; UI must stay honest."
  ].join("\n");
}

function packSpec(pack: ReadyPack): string {
  const templates = pack.content.templates ?? [];
  const related = RELATED[pack.id] ?? [];
  const perfect = PERFECT_FOR[pack.id] ?? ["Anyone who wants calmer structure"];
  const prompts = pack.content.aiCoachPrompts ?? [];

  return `# Product Spec — ${pack.title}

| Field | Value |
| --- | --- |
| **Pack id** | \`${pack.id}\` |
| **Kind** | content |
| **Category** | ${pack.category} |
| **Version** | ${pack.version} |
| **Icon** | \`${pack.icon}\` |
| **Source** | \`src/data/readyPacks/ready4/${slugFile(pack.id) === "life-admin" ? "lifeAdmin" : slugFile(pack.id) === "digital-life" ? "digitalLife" : slugFile(pack.id)}.ts\` |

---

## 1. Positioning

${pack.summary}

### Problem it solves

Reduces mental load by providing editable, shame-free structure for this life area — install once, then adapt every nudge.

### Core outcomes

${pack.features.map((f) => `- ${f}`).join("\n")}

### Perfect for

${perfect.map((p) => `- ${p}`).join("\n")}

---

## 2. Commercial / access

${editionPriceNote(pack)}

### Customers also buy (Edition 1)

${related.map((r) => `- ${r}`).join("\n") || "- —"}

---

## 3. Product principles (must hold)

- Warm, supportive copy — no guilt for skipped steps
- Every installed item is editable, snoozeable, dismissible
- Not medical, legal, or financial advice
${pack.healthDisclaimer ? `- **Health:** ${pack.healthDisclaimer}` : "- No clinical claims"}

---

## 4. Feature modules (in-app feature list)

${pack.features.map((f) => `- ${f}`).join("\n")}

---

## 5. Shipped templates (${templates.length})

${templates.map(formatTemplate).join("\n\n")}

---

## 6. AI Coach prompts (stored; Coach UI may be deferred)

${
    prompts.length
      ? prompts.map((p) => `- ${p}`).join("\n")
      : "- None defined on this pack"
  }

---

## 7. Install behaviour (product requirements)

1. User can preview title, summary, features, and templates before install.
2. Install copies templates into the user’s nudge store as editable items.
3. Provenance / pack origin may be shown on installed items.
4. Uninstall modes (where implemented): remove unedited-only or all items from pack.
5. Free packs install without purchase; paid packs respect entitlement / honest complimentary mode.

---

## 8. Acceptance criteria (QA)

- [ ] Pack appears in ReadyPacks catalogue with correct free/paid labelling
- [ ] Preview lists all ${templates.length} templates
- [ ] Install creates editable nudges matching template titles
- [ ] Checklist items appear where specified
- [ ] Speaking text present where specified
- [ ] Repeat / due offsets behave as defined (or degrade gracefully if calendar unset)
- [ ] Copy stays non-shaming; health disclaimer visible when required
- [ ] Billing honesty: no fake charge when RevenueCat keys empty

---

## 9. Out of scope for this pack

- Diagnosis, dosing, or treatment changes
- Guaranteed cloud sync of pack content
- Live AI Coach conversation (prompts only until Coach ships)
- Bundle pricing (see Edition 1 Volume 2 Part 16)

---

## 10. Traceability

- Catalogue order: \`src/data/readyPacks/ready4/index.ts\`
- Factory: \`ready4Pack()\` in \`src/data/readyPacks/packFactory.ts\`
- Edition 1 overview: \`docs/product/02-Ready4_Catalogue_Edition_1.md\`
`.trim();
}

function indexMarkdown(packs: ReadyPack[]): string {
  const rows = packs
    .map((p, i) => {
      const file = `${String(i + 1).padStart(2, "0")}-${slugFile(p.id)}.md`;
      const access = p.productId ? `\`${p.productId}\`` : "**Free**";
      return `| ${i + 1} | [${p.title}](./${file}) | \`${p.id}\` | ${access} | ${p.content.templates.length} |`;
    })
    .join("\n");

  return `# Ready 4 — Product specs (per pack)

Individual product specifications for each **Edition 1 Ready 4** content pack. Generated from live source modules under \`src/data/readyPacks/ready4/\`.

| # | Spec | Pack id | Access | Templates |
| ---: | --- | --- | --- | ---: |
${rows}

## Related docs

- [Product Spec Catalogue](../01-Product_Spec_Catalogue.md)
- [Ready 4 Catalogue Edition 1](../02-Ready4_Catalogue_Edition_1.md)
- [User Guides](../03-User_Guides.md)
- [Process Flows](../04-Process_Flows.md)

## Regenerate

\`\`\`bash
npx tsx scripts/generate-ready4-product-specs.ts
\`\`\`
`.trim();
}

function moduleFileHint(id: string): string {
  const map: Record<string, string> = {
    "ready4-life-admin": "lifeAdmin.ts",
    "ready4-digital-life": "digitalLife.ts"
  };
  if (map[id]) return map[id];
  const slug = id.replace(/^ready4-/, "");
  return `${slug}.ts`;
}

function fixSourcePath(markdown: string, pack: ReadyPack): string {
  const file = moduleFileHint(pack.id);
  return markdown.replace(
    /\| \*\*Source\*\* \| `[^`]+` \|/,
    `| **Source** | \`src/data/readyPacks/ready4/${file}\` |`
  );
}

mkdirSync(OUT_DIR, { recursive: true });

const indexPath = join(OUT_DIR, "README.md");
writeFileSync(indexPath, `${indexMarkdown(ready4ContentPacks)}\n`, "utf8");

ready4ContentPacks.forEach((pack, index) => {
  const file = `${String(index + 1).padStart(2, "0")}-${slugFile(pack.id)}.md`;
  const path = join(OUT_DIR, file);
  const body = fixSourcePath(packSpec(pack), pack);
  writeFileSync(path, `${body}\n`, "utf8");
  console.log("wrote", file);
});

console.log(`Done: ${ready4ContentPacks.length} pack specs → ${OUT_DIR}`);
