// RR-495 final audit · READ-ONLY production read (no write of any kind): the counts the pages show, the Einbürgerungstest
// catalogue per Land, and (with --export=<file>) every active objective item for the blind re-solve and the near-duplicate check.
//   node <run-apply.mjs> almi-goethe <clean worktree> scripts/rr495/ro-audit.ts [--export=<file.json>]
// Reaches the database only through prisma443() (Neon, port 443). Only findMany / groupBy / count are used.
import { writeFileSync } from "node:fs";
import { prisma443 } from "../rr420/db-443";
import { KATALOG_LAND_SECTION, KATALOG_SECTION } from "../../src/lib/rr482b/katalog";
import { shapeCounts } from "../../src/lib/rr482/counts";

const EXPORT = process.argv.find((a) => a.startsWith("--export="))?.slice(9);

async function main() {
  const db = prisma443();
  try {
    const g = await db.goetheItem.groupBy({ by: ["level", "module", "topicTag"], where: { active: true }, _count: { _all: true } });
    const e = await db.examItem.groupBy({ by: ["exam"], where: { active: true }, _count: { _all: true } });
    const c = shapeCounts(
      g.map((r) => ({ level: r.level, module: r.module, topicTag: r.topicTag, n: r._count._all })),
      e.map((r) => ({ exam: r.exam, n: r._count._all })),
    );
    console.log("PAGE COUNTS (as the pages compute them, active rows)");
    for (const l of c.goethe) console.log(`  ${l.level}: Lesen ${l.items.LESEN} · Hören ${l.items.HOEREN} · Schreiben ${l.items.SCHREIBEN} · Sprechen ${l.items.SPRECHEN} · whole tests ${l.tests}`);
    console.log(`  goetheTotal ${c.goetheTotal} · testsTotal ${c.testsTotal} · exams ${JSON.stringify(c.exams)} · examTotal ${c.examTotal}`);
    console.log(`  GoetheItem active ${await db.goetheItem.count({ where: { active: true } })} · ExamItem active ${await db.examItem.count({ where: { active: true } })}`);

    const kat = await db.examItem.count({ where: { exam: "EINBUERGERUNGSTEST", section: KATALOG_SECTION, active: true } });
    const land = await db.examItem.groupBy({ by: ["level"], where: { exam: "EINBUERGERUNGSTEST", section: KATALOG_LAND_SECTION, active: true }, _count: { _all: true } });
    const landAll = await db.examItem.count({ where: { exam: "EINBUERGERUNGSTEST", section: KATALOG_LAND_SECTION } });
    const landActive = land.reduce((s, r) => s + r._count._all, 0);
    console.log("EINBÜRGERUNGSTEST CATALOGUE");
    console.log(`  KATALOG active ${kat} · KATALOG_LAND active ${landActive} of ${landAll} rows`);
    console.log(`  per Land: ${land.sort((a, b) => a.level.localeCompare(b.level)).map((r) => `${r.level} ${r._count._all}`).join(" · ")}`);
    const notTen = land.filter((r) => r._count._all !== 10);
    console.log(`  Länder with 16 entries: ${land.length} · not 10/10: ${notTen.length ? notTen.map((r) => r.level).join(",") : "none"}`);

    if (EXPORT) {
      const gi = await db.goetheItem.findMany({ where: { active: true }, select: { id: true, level: true, module: true, taskType: true, title: true, prompt: true, payload: true, topicTag: true, createdAt: true } });
      const ei = await db.examItem.findMany({ where: { active: true }, select: { id: true, exam: true, level: true, section: true, taskType: true, title: true, prompt: true, payload: true, topicTag: true, createdAt: true } });
      writeFileSync(EXPORT, JSON.stringify({ goethe: gi, exam: ei }));
      console.log(`EXPORT: ${gi.length} GoetheItem + ${ei.length} ExamItem active rows written to the export file`);
    }
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => { console.error("FAILED", e instanceof Error ? e.message : e); process.exit(1); });
