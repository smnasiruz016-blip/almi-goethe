// RR-482 round 2 · the CREATE-ONLY write of the official BAMF catalogue (Einbürgerungstest): 300 general + 16 × 10 Land questions as
// ExamItem rows (sections KATALOG / KATALOG_LAND). Never run by the build; written only after the owner's "merged".
//   node <run-apply.mjs> almi-goethe <worktree> scripts/rr482/apply-katalog.ts                         dry run: writes nothing, prints the plan
//   node <run-apply.mjs> almi-goethe <worktree> scripts/rr482/apply-katalog.ts --write --yes-insert    the write: ONE transaction, then the readback
// A row already there and equal is left alone (a second run does nothing); a row with the same title but other content is BLOCKED (an
// UPDATE needs the owner's GREEN). No update, no delete, no table change. Picture questions without a faithful drawing are written INACTIVE.
// Reaches the database only through prisma443() (Neon, port 443).
import type { PrismaClient } from "@prisma/client";
import { katalogRows, KATALOG, KATALOG_SECTIONS, type KatalogRow } from "../../src/lib/rr482b/katalog";
import { sameJson } from "../../src/lib/rr420/plan";
import { prisma443, TX_LIMITS } from "../rr420/db-443";

type Db = Pick<PrismaClient, "examItem">;
type Live = { id: string; exam: string; level: string; section: string; taskType: string; title: string; prompt: string; payload: unknown; guidanceNote: string | null; timeLimitSeconds: number; topicTag: string; active: boolean; difficulty: string };
type Decision = { kind: "create" | "already" | "blocked"; row: KatalogRow; reason?: string };

const k4 = (r: { exam: string; level: string; section: string; title: string }) => `${r.exam}::${r.level}::${r.section}::${r.title}`;
const same = (l: Live, r: KatalogRow) =>
  l.taskType === r.taskType && l.prompt === r.prompt && l.guidanceNote === r.guidanceNote && l.timeLimitSeconds === r.timeLimitSeconds &&
  l.topicTag === r.topicTag && l.active === r.active && l.difficulty === r.difficulty && sameJson(l.payload, r.payload);

async function liveEinb(db: Db): Promise<Live[]> {
  return (await db.examItem.findMany({
    where: { exam: "EINBUERGERUNGSTEST" },
    select: { id: true, exam: true, level: true, section: true, taskType: true, title: true, prompt: true, payload: true, guidanceNote: true, timeLimitSeconds: true, topicTag: true, active: true, difficulty: true },
  })) as unknown as Live[];
}

export function decide(target: KatalogRow[], live: Live[]): Decision[] {
  const byKey = new Map(live.map((l) => [k4(l), l]));
  return target.map((r) => {
    const l = byKey.get(k4(r));
    if (!l) return { kind: "create", row: r };
    return same(l, r) ? { kind: "already", row: r } : { kind: "blocked", row: r, reason: `"${r.title}" is live (${l.id}) with other content: needs the owner's GREEN` };
  });
}

function counts(live: Live[]) {
  const o: Record<string, number> = {};
  for (const l of live) if (l.active) o[l.section] = (o[l.section] ?? 0) + 1;
  return o;
}

async function plan(db: Db) {
  const target = katalogRows();
  const live = await liveEinb(db);
  const d = decide(target, live);
  const totalActive = await db.examItem.count({ where: { active: true } });
  return { target, live, d, totalActive };
}

function report(p: Awaited<ReturnType<typeof plan>>) {
  const n = (k: Decision["kind"]) => p.d.filter((x) => x.kind === k).length;
  const creates = p.d.filter((x) => x.kind === "create");
  console.log("RR-482 BAMF catalogue plan (a dry run writes nothing)");
  console.log(`source: ${KATALOG.title} · Stand ${KATALOG.stand} · ${KATALOG.url}`);
  console.log(`keys: ${KATALOG.keySource.name} (${KATALOG.keySource.url}), read ${KATALOG.keySource.readOn}`);
  console.log("migration: none");
  console.log(`catalogue rows: ${p.target.length} in the content (${p.target.filter((r) => r.section === "KATALOG").length} general + ${p.target.filter((r) => r.section === "KATALOG_LAND").length} Land) · ${n("create")} to create (${creates.filter((x) => x.row.active).length} active, ${creates.filter((x) => !x.row.active).length} inactive) · ${n("already")} already there · ${n("blocked")} blocked`);
  for (const x of p.d.filter((x) => x.kind === "blocked")) console.log(`  BLOCKED ${x.row.title}: ${x.reason}`);
  for (const x of creates.filter((x) => !x.row.active)) console.log(`  INACTIVE ${x.row.title} (picture "${x.row.payload.picture}" not drawn)`);
  const before = counts(p.live);
  const after = { ...before };
  for (const x of creates) if (x.row.active) after[x.row.section] = (after[x.row.section] ?? 0) + 1;
  console.log("active Einbürgerungstest rows per section, before → after:");
  for (const s of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) console.log(`  ${s}: ${before[s] ?? 0} → ${after[s] ?? 0}`);
  const add = creates.filter((x) => x.row.active).length;
  console.log(`  Einbürgerungstest rows in the table: ${p.live.length} → ${p.live.length + creates.length}; all active ExamItem rows: ${p.totalActive} → ${p.totalActive + add}`);
  console.log(`  (the deploy seeder leaves sections ${KATALOG_SECTIONS.join(" / ")} alone)`);
}

export async function run(db: PrismaClient, opts: { write: boolean; yes: boolean }): Promise<number> {
  const p = await plan(db);
  report(p);
  if (!opts.write) { console.log("DRY RUN: nothing written."); return 0; }
  if (!opts.yes) { console.log("NOT WRITTEN: the write needs --yes-insert as well."); return 1; }
  if (p.d.some((x) => x.kind === "blocked")) { console.log("NOT WRITTEN: a row is blocked (see above)."); return 1; }
  const started = Date.now();
  await db.$transaction(async (tx) => {
    const again = decide(katalogRows(), await liveEinb(tx as unknown as Db)); // decided again INSIDE the transaction
    if (again.some((x) => x.kind === "blocked")) throw new Error("a row became blocked: rolled back");
    const data = again.filter((x) => x.kind === "create").map((x) => ({ ...x.row, payload: x.row.payload as object }));
    if (!data.length) return;
    const r = await (tx as unknown as Db).examItem.createMany({ data });
    if (r.count !== data.length) throw new Error(`the insert added ${r.count} rows, expected ${data.length}: rolled back`);
    console.log(`  inserted ${r.count} rows; committing…`);
  }, TX_LIMITS);
  console.log(`committed after ${Math.round((Date.now() - started) / 1000)} s`);
  const back = await plan(db);
  const ok = back.d.filter((x) => x.kind === "already").length, left = back.d.filter((x) => x.kind === "create").length, bl = back.d.filter((x) => x.kind === "blocked").length;
  console.log(`READBACK (by content: every field and the payload compared as parsed JSON): in place ${ok} of ${back.target.length}; blocked ${bl}; left ${left}.`);
  report(back);
  return ok === back.target.length ? 0 : 1;
}

if (process.argv[1] && /apply-katalog\.ts$/.test(process.argv[1])) {
  const db = prisma443();
  run(db, { write: process.argv.includes("--write"), yes: process.argv.includes("--yes-insert") })
    .then((code) => { process.exitCode = code; })
    .catch((e) => { console.error(`STOPPED: ${String((e as Error)?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[url hidden]").slice(0, 800)}`); process.exitCode = 1; })
    .finally(() => db.$disconnect());
}
