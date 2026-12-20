/**
 * RR-482 gap 4 · the TRUE practice volume, counted from the database (active rows only), for the home and exam pages. Nothing is
 * rounded up or estimated: if the database cannot be read, the pages show no number at all (null), never a guess.
 */
import { prisma } from "@/lib/prisma";
import { MT_TOPIC } from "@/lib/rr420/format";

export type LevelCount = { level: string; tests: number; items: Record<"LESEN" | "HOEREN" | "SCHREIBEN" | "SPRECHEN", number> };
export type PracticeCounts = { goethe: LevelCount[]; exams: Record<string, number>; goetheTotal: number; testsTotal: number; examTotal: number };

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

/** pure: shape the grouped rows (also used by the gate with a fixture) */
export function shapeCounts(
  goethe: { level: string; module: string; topicTag: string; n: number }[],
  exams: { exam: string; n: number }[],
): PracticeCounts {
  const levels: LevelCount[] = LEVELS.map((level) => ({ level, tests: 0, items: { LESEN: 0, HOEREN: 0, SCHREIBEN: 0, SPRECHEN: 0 } }));
  for (const g of goethe) {
    const l = levels.find((x) => x.level === g.level);
    if (!l) continue;
    if (g.topicTag === MT_TOPIC) l.tests += g.n;
    else if (g.module in l.items) l.items[g.module as keyof LevelCount["items"]] += g.n;
  }
  const ex: Record<string, number> = {};
  for (const e of exams) ex[e.exam] = (ex[e.exam] ?? 0) + e.n;
  const goetheTotal = levels.reduce((s, l) => s + Object.values(l.items).reduce((a, b) => a + b, 0), 0);
  return { goethe: levels, exams: ex, goetheTotal, testsTotal: levels.reduce((s, l) => s + l.tests, 0), examTotal: Object.values(ex).reduce((a, b) => a + b, 0) };
}

/** the live counts, or null when the database cannot be read (then no number is shown) */
export async function practiceCounts(): Promise<PracticeCounts | null> {
  try {
    const g = await prisma.goetheItem.groupBy({ by: ["level", "module", "topicTag"], where: { active: true }, _count: { _all: true } });
    const e = await prisma.examItem.groupBy({ by: ["exam"], where: { active: true }, _count: { _all: true } });
    return shapeCounts(
      g.map((r) => ({ level: r.level, module: r.module, topicTag: r.topicTag, n: r._count._all })),
      e.map((r) => ({ exam: r.exam, n: r._count._all })),
    );
  } catch {
    return null;
  }
}
