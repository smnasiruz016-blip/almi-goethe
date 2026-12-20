// RR-482 STEP 0 · read-only live inventory of the AlmiGoethe bank (no write of any kind).
//   node run-apply.mjs almi-goethe <worktree> scripts/rr482/inventory.mts [--out <file.json>]
// Counts every GoetheItem per level × module × kind (Modelltest / practice item) and every ExamItem per exam × level × section,
// lists the Modelltest rows with their Teil heads, and counts the attempts on the rows the format fixes would touch.
import { writeFileSync } from "node:fs";
import { prisma443 } from "../rr420/db-443";

const db = prisma443();
const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null;

const items = await db.goetheItem.findMany({ select: { id: true, level: true, module: true, taskType: true, title: true, topicTag: true, active: true, payload: true, timeLimitSeconds: true } });
const exams = await db.examItem.findMany({ select: { id: true, exam: true, level: true, section: true, taskType: true, title: true, active: true, payload: true } });

const count = (rows: Record<string, unknown>[], key: (r: Record<string, unknown>) => string) => {
  const m: Record<string, number> = {};
  for (const r of rows) m[key(r)] = (m[key(r)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(m).sort());
};
const gi = items as unknown as Record<string, unknown>[];
console.log(`GoetheItem rows: ${items.length} (active ${items.filter((i) => i.active).length})`);
console.log("GoetheItem ACTIVE per level × module × kind:");
for (const [k, v] of Object.entries(count(gi.filter((i) => i.active), (i) => `${i.level} ${i.module} ${i.topicTag === "modelltest" ? "modelltest" : "item"}`))) console.log(`  ${k}: ${v}`);
const ei = exams as unknown as Record<string, unknown>[];
console.log(`ExamItem rows: ${exams.length} (active ${exams.filter((i) => i.active).length})`);
console.log("ExamItem ACTIVE per exam × level × section:");
for (const [k, v] of Object.entries(count(ei.filter((i) => i.active), (i) => `${i.exam} ${i.level} ${i.section}`))) console.log(`  ${k}: ${v}`);

const mts = items.filter((i) => i.topicTag === "modelltest").sort((a, b) => a.id.localeCompare(b.id));
console.log(`Modelltest rows: ${mts.length}`);
for (const m of mts) {
  const p = m.payload as { teile?: { n: number; head: string; items: unknown[] }[] };
  if (/-t1-/.test(m.id)) console.log(`  ${m.id} active=${m.active} ${m.timeLimitSeconds}s :: ${(p.teile ?? []).map((t) => `${t.n}:${t.head.slice(0, 60)}`).join(" | ")}`);
}
const touched = mts.filter((m) => /^rr420-(b2|a2)-/.test(m.id)).map((m) => m.id);
const att = await db.goetheAttempt.groupBy({ by: ["itemId", "status"], where: { itemId: { in: touched } }, _count: { _all: true } });
console.log(`attempts on A2/B2 Modelltest rows: ${att.reduce((n, a) => n + a._count._all, 0)}`);
for (const a of att) console.log(`  ${a.itemId} ${a.status}: ${a._count._all}`);
const einb = exams.filter((e) => e.exam === "EINBUERGERUNGSTEST");
console.log(`Einbürgerungstest rows: ${einb.length} · per level: ${JSON.stringify(count(einb as unknown as Record<string, unknown>[], (e) => String(e.level)))}`);
if (einb[0]) console.log(`  sample payload keys: ${Object.keys(einb[0].payload as object).join(",")} · section ${einb[0].section} · taskType ${einb[0].taskType}`);
if (out) writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), items, exams }, null, 1));
await db.$disconnect();
