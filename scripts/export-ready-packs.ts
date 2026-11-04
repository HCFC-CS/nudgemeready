import { writeFileSync, mkdirSync } from "node:fs";
import { listPacks } from "../src/data/readyPacks/catalogue";

const packs = listPacks();
const outDir = "exports";
mkdirSync(outDir, { recursive: true });

type ExportPack = {
  id: string;
  title: string;
  kind: string;
  category: string;
  version: string;
  productId: string | null;
  summary: string;
  healthDisclaimer: string | null;
  features: string[];
  templates: Array<{
    id: string;
    title: string;
    type: string;
    notes: string | null;
    speakingReminderText: string | null;
    dueInDays: number | null;
    reminderInDays: number | null;
    priority: string | null;
    repeatRule: unknown | null;
    listItems: string[];
  }>;
  aiCoachPrompts: string[];
  badges: Array<{ id: string; title: string; description: string }>;
  crewRecommendations: Array<{ roleHint: string; reason: string }>;
  theme: unknown | null;
  voice: unknown | null;
  character: unknown | null;
};

const exported: ExportPack[] = packs.map((p) => ({
  id: p.id,
  title: p.title,
  kind: p.kind,
  category: p.category,
  version: p.version,
  productId: p.productId ?? null,
  summary: p.summary,
  healthDisclaimer: p.healthDisclaimer ?? null,
  features: p.features ?? [],
  templates: (p.content.templates ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    type: t.type,
    notes: t.notes ?? null,
    speakingReminderText: t.speakingReminderText ?? null,
    dueInDays: t.dueInDays ?? null,
    reminderInDays: t.reminderInDays ?? null,
    priority: t.priority ?? null,
    repeatRule: t.repeatRule ?? null,
    listItems: (t.listItems ?? []).map((li) => li.title)
  })),
  aiCoachPrompts: p.content.aiCoachPrompts ?? [],
  badges: (p.content.badges ?? []).map((b) => ({
    id: b.id,
    title: b.title,
    description: b.description
  })),
  crewRecommendations: (p.content.crewRecommendations ?? []).map((c) => ({
    roleHint: c.roleHint,
    reason: c.reason
  })),
  theme: p.content.theme ?? null,
  voice: p.content.voice ?? null,
  character: p.content.character ?? null
}));

const jsonPath = `${outDir}/ready-packs-all.json`;
writeFileSync(
  jsonPath,
  JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      totalPacks: exported.length,
      contentPacks: exported.filter((p) => p.kind === "content").length,
      cosmeticPacks: exported.filter((p) => p.kind !== "content").length,
      packs: exported
    },
    null,
    2
  ),
  "utf8"
);

const mdLines: string[] = [];
mdLines.push("# Nudge Me Ready — All ReadyPacks");
mdLines.push("");
mdLines.push(`Exported: ${new Date().toISOString()}`);
mdLines.push(`Total packs: ${exported.length}`);
mdLines.push("");

for (const p of exported) {
  mdLines.push("---");
  mdLines.push("");
  mdLines.push(`## ${p.title}`);
  mdLines.push("");
  mdLines.push(`- **ID:** \`${p.id}\``);
  mdLines.push(`- **Kind:** ${p.kind}`);
  mdLines.push(`- **Category:** ${p.category}`);
  mdLines.push(`- **Version:** ${p.version}`);
  mdLines.push(`- **Product ID:** ${p.productId ?? "Free (none)"}`);
  mdLines.push("");
  mdLines.push(p.summary);
  mdLines.push("");
  if (p.healthDisclaimer) {
    mdLines.push(`> ${p.healthDisclaimer}`);
    mdLines.push("");
  }
  if (p.features.length) {
    mdLines.push("### Features");
    mdLines.push("");
    for (const f of p.features) mdLines.push(`- ${f}`);
    mdLines.push("");
  }
  if (p.templates.length) {
    mdLines.push(`### Templates (${p.templates.length})`);
    mdLines.push("");
    for (const t of p.templates) {
      const meta: string[] = [`type: ${t.type}`];
      if (t.dueInDays != null) meta.push(`due +${t.dueInDays}d`);
      if (t.repeatRule) meta.push(`repeat: ${JSON.stringify(t.repeatRule)}`);
      if (t.priority) meta.push(`priority: ${t.priority}`);
      mdLines.push(`#### ${t.title}`);
      mdLines.push("");
      mdLines.push(`*${meta.join(" · ")}*`);
      mdLines.push("");
      if (t.notes) {
        mdLines.push(t.notes);
        mdLines.push("");
      }
      if (t.speakingReminderText) {
        mdLines.push(`Speak: ${t.speakingReminderText}`);
        mdLines.push("");
      }
      if (t.listItems.length) {
        for (const item of t.listItems) mdLines.push(`- ${item}`);
        mdLines.push("");
      }
    }
  }
  if (p.aiCoachPrompts.length) {
    mdLines.push("### AI coach prompts");
    mdLines.push("");
    p.aiCoachPrompts.forEach((x, i) => mdLines.push(`${i + 1}. ${x}`));
    mdLines.push("");
  }
  if (p.badges.length) {
    mdLines.push("### Badges");
    mdLines.push("");
    for (const b of p.badges) mdLines.push(`- **${b.title}:** ${b.description}`);
    mdLines.push("");
  }
  if (p.crewRecommendations.length) {
    mdLines.push("### Crew tips");
    mdLines.push("");
    for (const c of p.crewRecommendations) mdLines.push(`- **${c.roleHint}:** ${c.reason}`);
    mdLines.push("");
  }
  if (p.theme) {
    mdLines.push("### Theme");
    mdLines.push("");
    mdLines.push("```json");
    mdLines.push(JSON.stringify(p.theme, null, 2));
    mdLines.push("```");
    mdLines.push("");
  }
  if (p.voice) {
    mdLines.push("### Voice");
    mdLines.push("");
    mdLines.push("```json");
    mdLines.push(JSON.stringify(p.voice, null, 2));
    mdLines.push("```");
    mdLines.push("");
  }
  if (p.character) {
    mdLines.push("### Character");
    mdLines.push("");
    mdLines.push("```json");
    mdLines.push(JSON.stringify(p.character, null, 2));
    mdLines.push("```");
    mdLines.push("");
  }
}

const mdPath = `${outDir}/ready-packs-all.md`;
writeFileSync(mdPath, mdLines.join("\n"), "utf8");

console.log(`Wrote ${jsonPath}`);
console.log(`Wrote ${mdPath}`);
console.log(`packs=${exported.length}`);
