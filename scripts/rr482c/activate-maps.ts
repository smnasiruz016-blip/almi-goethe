// RR-482 round 3 · switch ON the 16 map questions (Land Aufgabe 8, "Welches Bundesland ist …?") in production: an UPDATE of 16 existing
// ExamItem rows, active false → true, nothing else. Owner GREEN (20 Dec evening). Run ONLY after the PR that serves the maps is merged
// and its production deploy is READY: with --write the script first fetches the 16 static maps from the live site and refuses unless
// every one is served and equal to this checkout's file (the inline drawing the question shows ships in the same deploy).
//   node <run-apply.mjs> almi-goethe <clean worktree at main> scripts/rr482c/activate-maps.ts
//        dry run: reads only, lists the 16 rows and what would change
//   node <run-apply.mjs> almi-goethe <clean worktree at main> scripts/rr482c/activate-maps.ts --write --yes-update --rollback=<file.json>
//        saves a before-image of the 16 rows to <file.json> (refuses if it exists), updates them in ONE transaction, reads them back
// Reaches the database only through prisma443() (Neon, port 443).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PrismaClient } from "@prisma/client";
import { katalogRows, KATALOG_LAND_SECTION } from "../../src/lib/rr482b/katalog";
import { sameJson } from "../../src/lib/rr420/plan";
import { prisma443 } from "../rr420/db-443";

const SITE = process.argv.find((a) => a.startsWith("--site="))?.slice(7) ?? "https://almigoethe.almiworld.com";
const ROLLBACK = process.argv.find((a) => a.startsWith("--rollback="))?.slice(11);
type Db = Pick<PrismaClient, "examItem">;
const SELECT = { id: true, exam: true, level: true, section: true, taskType: true, title: true, prompt: true, payload: true, guidanceNote: true, timeLimitSeconds: true, topicTag: true, active: true, difficulty: true } as const;
type Live = { id: string; exam: string; level: string; section: string; taskType: string; title: string; prompt: string; payload: unknown; guidanceNote: string | null; timeLimitSeconds: number; topicTag: string; active: boolean; difficulty: string };

/** the 16 target rows from the source: the Land Aufgabe 8 rows, active in this checkout because their map is drawn */
export const targets = () => katalogRows().filter((r) => r.section === KATALOG_LAND_SECTION && r.payload.nr === 8);

const sameExceptActive = (l: Live, r: ReturnType<typeof targets>[number]) =>
  l.exam === r.exam && l.level === r.level && l.taskType === r.taskType && l.prompt === r.prompt && l.guidanceNote === r.guidanceNote &&
  l.timeLimitSeconds === r.timeLimitSeconds && l.topicTag === r.topicTag && l.difficulty === r.difficulty && sameJson(l.payload, r.payload);

async function plan(db: Db) {
  const want = targets();
  if (want.length !== 16 || want.some((r) => !r.active)) throw new Error(`this checkout does not serve the 16 maps (${want.filter((r) => r.active).length} active of ${want.length}): use main after the maps PR`);
  const live = (await db.examItem.findMany({ where: { exam: "EINBUERGERUNGSTEST", section: KATALOG_LAND_SECTION, title: { in: want.map((r) => r.title) } }, select: SELECT })) as unknown as Live[];
  const rows = want.map((r) => {
    const l = live.filter((x) => x.title === r.title && x.level === r.level);
    if (l.length !== 1) return { r, l: null, kind: "missing" as const };
    if (!sameExceptActive(l[0], r)) return { r, l: l[0], kind: "differs" as const };
    return { r, l: l[0], kind: l[0].active ? ("already" as const) : ("switch" as const) };
  });
  return rows;
}

function report(rows: Awaited<ReturnType<typeof plan>>) {
  console.log("RR-482c · switch on the 16 map questions (a dry run writes nothing)");
  for (const x of rows) console.log(`  ${x.kind.padEnd(8)} ${x.r.title}${x.l ? ` (${x.l.id}) active ${x.l.active} → true` : ""}`);
  const n = (k: string) => rows.filter((x) => x.kind === k).length;
  console.log(`rows: 16 · to switch on ${n("switch")} · already on ${n("already")} · missing ${n("missing")} · content differs ${n("differs")}`);
  console.log("change: active false → true ONLY (no other column, no other row)");
}

async function mapsServed(): Promise<string[]> {
  const bad: string[] = [];
  for (const r of targets()) {
    const c = r.payload.bundesland!;
    const local = readFileSync(join(process.cwd(), "public/einbuergerung/karten", `karte-${c}.svg`), "utf8");
    try {
      const res = await fetch(`${SITE}/einbuergerung/karten/karte-${c}.svg`, { cache: "no-store" });
      const body = res.ok ? await res.text() : "";
      if (body !== local) bad.push(`karte-${c}: HTTP ${res.status}${res.ok ? ", not this checkout's drawing" : ""}`);
    } catch (e) { bad.push(`karte-${c}: ${String((e as Error).message).slice(0, 80)}`); }
  }
  return bad;
}

export async function run(db: PrismaClient, opts: { write: boolean; yes: boolean }): Promise<number> {
  const rows = await plan(db);
  report(rows);
  if (!opts.write) { console.log("DRY RUN: nothing written."); return 0; }
  if (!opts.yes) { console.log("NOT WRITTEN: the write needs --yes-update as well."); return 1; }
  if (!ROLLBACK) { console.log("NOT WRITTEN: give --rollback=<file.json> for the before-image."); return 1; }
  if (existsSync(ROLLBACK)) { console.log(`NOT WRITTEN: ${ROLLBACK} exists already (never overwrite a before-image).`); return 1; }
  if (rows.some((x) => x.kind === "missing" || x.kind === "differs")) { console.log("NOT WRITTEN: a row is missing or differs (see above)."); return 1; }
  const bad = await mapsServed();
  if (bad.length) { console.log(`NOT WRITTEN: the live site does not serve the maps of this checkout (${bad.length}): ${bad.slice(0, 4).join("; ")}`); return 1; }
  console.log(`maps served: 16 of 16 static maps on ${SITE} equal this checkout's files`);
  const ids = rows.filter((x) => x.kind === "switch").map((x) => x.l!.id);
  writeFileSync(ROLLBACK, JSON.stringify({ what: "RR-482c before-image: the 16 map questions before active → true", takenAt: new Date().toISOString(), rows: rows.map((x) => x.l) }, null, 1));
  console.log(`before-image saved: ${ROLLBACK} (${rows.length} rows)`);
  const started = Date.now();
  await db.$transaction(async (tx) => {
    const r = await (tx as unknown as Db).examItem.updateMany({ where: { id: { in: ids }, active: false, section: KATALOG_LAND_SECTION, exam: "EINBUERGERUNGSTEST" }, data: { active: true } });
    if (r.count !== ids.length) throw new Error(`the update changed ${r.count} rows, expected ${ids.length}: rolled back`);
    console.log(`  updated ${r.count} rows; committing…`);
  }, { timeout: 300_000, maxWait: 60_000 });
  console.log(`committed after ${Math.round((Date.now() - started) / 1000)} s`);
  const back = await plan(db);
  const ok = back.filter((x) => x.kind === "already").length;
  console.log(`READBACK (every column compared with the source row, payload as parsed JSON): ${ok} of 16 active and equal to the source`);
  report(back);
  return ok === 16 ? 0 : 1;
}

if (process.argv[1] && /activate-maps\.ts$/.test(process.argv[1])) {
  const db = prisma443();
  run(db, { write: process.argv.includes("--write"), yes: process.argv.includes("--yes-update") })
    .then((code) => { process.exitCode = code; })
    .catch((e) => { console.error(`STOPPED: ${String((e as Error)?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[url hidden]").slice(0, 800)}`); process.exitCode = 1; })
    .finally(() => db.$disconnect());
}
