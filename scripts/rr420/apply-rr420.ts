// RR-420 · the OWNER's write — run by the owner only, through C:\Projects\_handoffs\RR420_owner_block.ps1. Never by the build.
//   npx tsx scripts/rr420/apply-rr420.ts                                      dry run: writes nothing, prints the whole plan
//   $env:RR420_CONFIRM='YES'; npx tsx scripts/rr420/apply-rr420.ts --apply    the write: ONE transaction, then the readback
// It reaches the database only through prisma443() (Neon, port 443, IPv4 only inside this process). It stops before anything if an
// input's md5 differs or a shipped clip is not the checked one. No table changes (no migration). Nothing is deleted: a live Hören
// item whose clip failed the listen check is made inactive and keeps its attempts. A row that differs is BLOCKED, listed, left as it is.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { counts, decide, targetRows, type Decision, type LiveRow } from "../../src/lib/rr420/plan";
import { md5Problems } from "./inputs";
import { prisma443, confirmed, TX_LIMITS } from "./db-443";

const ROOT = process.cwd();
export const MANIFEST_FILE = join(ROOT, "src", "content", "rr420-audio", "manifest.json");
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
type Db = Pick<PrismaClient, "goetheItem">;

/** a clip counts as checked only when the manifest says its listen check passed AND the file on disk is the one that was checked */
export function clipChecker(file = MANIFEST_FILE): (id: string) => boolean {
  if (!existsSync(file)) throw new Error("STOP: no audio manifest (src/content/rr420-audio/manifest.json). The audio has not been checked.");
  const m = JSON.parse(readFileSync(file, "utf8")) as Record<string, { file: string; sha256: string; listen: { ok: boolean } }>;
  const cache = new Map<string, boolean>();
  return (id) => {
    if (cache.has(id)) return cache.get(id)!;
    const e = m[id];
    const f = e ? join(ROOT, "public", ...e.file.split("/")) : "";
    const ok = !!e && e.listen.ok && existsSync(f) && sha(readFileSync(f)) === e.sha256;
    cache.set(id, ok);
    return ok;
  };
}

export async function plan(db: Db) {
  const bad = md5Problems();
  if (bad.length) throw new Error(`STOP: an input differs from its pinned md5 (nothing was read from it):\n  ${bad.join("\n  ")}`);
  const ok = clipChecker();
  const target = targetRows(ok);
  const live = (await db.goetheItem.findMany({ select: { id: true, level: true, module: true, taskType: true, title: true, prompt: true, payload: true, topicTag: true, timeLimitSeconds: true, active: true } })) as unknown as LiveRow[];
  const d = decide(target, live, ok);
  return { target, live, d, ...counts(live, d) };
}

export function report(r: Awaited<ReturnType<typeof plan>>) {
  const n = (k: Decision["kind"]) => r.d.filter((x) => x.kind === k).length;
  console.log("RR-420 plan (a dry run writes nothing)");
  console.log("migration: none (RR-420 changes no table)");
  console.log(`Modelltest rows: ${r.target.length} in the content · ${n("create")} to create (${r.d.filter((x) => x.kind === "create" && x.row.active).length} active, ${r.d.filter((x) => x.kind === "create" && !x.row.active).length} inactive) · ${n("already")} already there · ${n("blocked")} blocked`);
  for (const x of r.d) if (x.kind === "create" && !x.row.active) console.log(`  INACTIVE ${x.row.id}: clips that failed the listen check: ${x.row.failedClips.join(", ")}`);
  for (const x of r.d) if (x.kind === "blocked") console.log(`  BLOCKED ${x.row.id}: ${x.reason}`);
  console.log(`live Hören items whose clip failed the listen check: ${n("deactivate")} to make inactive, ${n("deactivated-already")} already inactive`);
  for (const x of r.d) if (x.kind === "deactivate") console.log(`  DEACTIVATE ${x.live.id} "${x.live.title}" (clip ${x.clip})`);
  console.log("active GoetheItem rows per level × module, before → after:");
  for (const k of [...new Set([...Object.keys(r.before), ...Object.keys(r.after)])].sort()) console.log(`  ${k}: ${r.before[k] ?? 0} → ${r.after[k] ?? 0}`);
  const tot = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  console.log(`  total active: ${tot(r.before)} → ${tot(r.after)} (rows in the table: ${r.live.length} → ${r.live.length + n("create")})`);
}

export const WRITE_BATCH = 10;
const chunks = <T,>(xs: T[], n = WRITE_BATCH) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** the write in few round trips (RR-419 fix 1): batched statements, values always bound (Prisma.sql), never pasted into the SQL */
export async function write(tx: Pick<PrismaClient, "$executeRaw">, d: Decision[], progress: (line: string) => void = console.log) {
  const creates = d.filter((x): x is Extract<Decision, { kind: "create" }> => x.kind === "create");
  const deacts = d.filter((x): x is Extract<Decision, { kind: "deactivate" }> => x.kind === "deactivate");
  let done = 0;
  const total = creates.length + deacts.length;
  for (const part of chunks(creates)) {
    const values = Prisma.join(part.map(({ row: r }) => Prisma.sql`(${r.id}::text, ${r.level}::text::"GoetheLevel", ${r.module}::text::"GoetheModule", ${r.taskType}::text::"GoetheTaskType", ${r.title}::text, ${r.prompt}::text, ${JSON.stringify(r.payload)}::jsonb, ${r.difficulty}::text::"GoetheDifficulty", ${r.guidanceNote}::text, ${r.timeLimitSeconds}::int, ${r.topicTag}::text, ${r.active}::boolean)`));
    const n = await tx.$executeRaw`INSERT INTO "GoetheItem" ("id", "level", "module", "taskType", "title", "prompt", "payload", "difficulty", "guidanceNote", "timeLimitSeconds", "topicTag", "active") VALUES ${values}`;
    if (n !== part.length) throw new Error(`a create batch added ${n} rows, expected ${part.length}: rolled back`);
    done += n; progress(`  written ${done} of ${total} (new Modelltest rows)`);
  }
  if (deacts.length) {
    const ids = deacts.map((x) => x.live.id);
    const n = await tx.$executeRaw`UPDATE "GoetheItem" SET "active" = false WHERE "id" IN (${Prisma.join(ids)}) AND "active" = true`;
    if (n !== ids.length) throw new Error(`the deactivation changed ${n} rows, expected ${ids.length}: rolled back`);
    done += n; progress(`  written ${done} of ${total} (live items made inactive)`);
  }
  return { total, statements: chunks(creates).length + (deacts.length ? 1 : 0) };
}

export async function run(db: PrismaClient, opts: { apply: boolean; yes: boolean; expectFresh?: boolean; txTimeoutMs?: number }): Promise<number> {
  const r = await plan(db);
  report(r);
  const blocked = r.d.filter((x) => x.kind === "blocked").length;
  if (opts.expectFresh) {
    const already = r.d.filter((x) => x.kind === "already").length;
    if (already || blocked) { console.log(`STOP: production is not as expected: ${already} already written, ${blocked} blocked. Nothing written; send this output to CC.`); return 2; }
    console.log("FRESH: no RR-420 row is in production yet, and nothing is blocked.");
  }
  if (!opts.apply) { console.log("DRY RUN: nothing written."); return 0; }
  if (!opts.yes) { console.log("NOT WRITTEN: the write needs RR420_CONFIRM=YES (capital letters)."); return 1; }
  const started = Date.now();
  const limits = { ...TX_LIMITS, ...(opts.txTimeoutMs ? { timeout: opts.txTimeoutMs } : {}) };
  console.log(`writing in ONE transaction (limit ${Math.round(limits.timeout / 60000)} min); progress:`);
  await db.$transaction(async (tx) => {
    const again = await plan(tx as unknown as Db); // the plan is made again INSIDE the transaction
    const w = await write(tx as unknown as PrismaClient, again.d, (line) => console.log(`${line} · ${Math.round((Date.now() - started) / 1000)} s`));
    console.log(`  ${w.total} changes in ${w.statements} statements; committing…`);
  }, limits);
  console.log(`committed after ${Math.round((Date.now() - started) / 1000)} s`);
  const back = await plan(db);
  const left = back.d.filter((x) => x.kind === "create" || x.kind === "deactivate").length;
  const bl = back.d.filter((x) => x.kind === "blocked").length;
  const tot = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  console.log(`WROTE in one transaction. Readback: Modelltest rows in place ${back.d.filter((x) => x.kind === "already").length} of ${back.target.length}, total active ${tot(back.before)}; blocked ${bl}, left to do ${left}.`);
  return left === 0 && bl === 0 ? 0 : 1;
}

if (process.argv[1] && /apply-rr420\.ts$/.test(process.argv[1])) {
  const db = prisma443();
  run(db, { apply: process.argv.includes("--apply"), yes: confirmed(), expectFresh: process.argv.includes("--expect-fresh") })
    .then((code) => { process.exitCode = code; })
    .catch((e) => { console.error(`STOPPED: ${String((e as Error)?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[url hidden]").slice(0, 800)}`); process.exitCode = 1; })
    .finally(() => db.$disconnect());
}
