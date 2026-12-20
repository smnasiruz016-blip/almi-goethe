// RR-482 · the owner's CREATE-ONLY write of the 12 pack-mock Modelltest rows (B1/B2 Übungstest 1–3, Lesen + Hören). Never run by the build.
//   node <run-apply.mjs> almi-goethe <worktree> scripts/rr482/apply-rr482.ts                         dry run: writes nothing, prints the plan
//   node <run-apply.mjs> almi-goethe <worktree> scripts/rr482/apply-rr482.ts --write --yes-insert    the write: ONE transaction, then the readback
// Reaches the database only through prisma443() (Neon, port 443). Stops before anything if a pack file's md5 differs or a clip is not the
// checked one. No table change, no UPDATE, no delete: the 15 format UPDATEs of live RR-420 rows are only LISTED (they need the owner's GREEN).
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { counts, decide, formatUpdates, targetRows, type Decision, type LiveRow } from "../../src/lib/rr482/plan";
import { PACK_MD5 } from "../../src/lib/rr482/pack-mocks";
import { prisma443, TX_LIMITS } from "../rr420/db-443";

const ROOT = process.cwd();
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
type Db = Pick<PrismaClient, "goetheItem" | "goetheAttempt">;

export function md5Problems(): string[] {
  return Object.entries(PACK_MD5).flatMap(([f, want]) => {
    const p = join(ROOT, "src", "content", "rr482", f);
    if (!existsSync(p)) return [`${f}: missing`];
    const got = createHash("md5").update(readFileSync(p)).digest("hex");
    return got === want ? [] : [`${f}: md5 ${got}, pinned ${want}`];
  });
}

export function clipChecker(file = join(ROOT, "src", "content", "rr482-audio", "manifest.json")): (id: string) => boolean {
  if (!existsSync(file)) throw new Error("STOP: no RR-482 audio manifest.");
  const m = JSON.parse(readFileSync(file, "utf8")) as Record<string, { file: string; sha256: string; listen: { ok: boolean } }>;
  return (id) => {
    const e = m[id];
    const f = e ? join(ROOT, "public", ...e.file.split("/")) : "";
    return !!e && e.listen.ok && existsSync(f) && sha(readFileSync(f)) === e.sha256;
  };
}

export async function plan(db: Db) {
  const bad = md5Problems();
  if (bad.length) throw new Error(`STOP: a pack file differs from its pinned md5:\n  ${bad.join("\n  ")}`);
  const target = targetRows(clipChecker());
  const live = (await db.goetheItem.findMany({ select: { id: true, level: true, module: true, taskType: true, title: true, prompt: true, payload: true, topicTag: true, timeLimitSeconds: true, active: true } })) as unknown as LiveRow[];
  const d = decide(target, live);
  const updates = formatUpdates(live);
  const att = updates.length ? await db.goetheAttempt.groupBy({ by: ["itemId"], where: { itemId: { in: updates.map((u) => u.id) } }, _count: { _all: true } }) : [];
  for (const u of updates) u.scoredAttempts = att.find((a) => a.itemId === u.id)?._count._all ?? 0;
  return { target, live, d, updates, ...counts(live, d) };
}

export function report(r: Awaited<ReturnType<typeof plan>>) {
  const n = (k: Decision["kind"]) => r.d.filter((x) => x.kind === k).length;
  console.log("RR-482 plan (a dry run writes nothing)");
  console.log("migration: none");
  console.log(`pack-mock rows: ${r.target.length} in the content · ${n("create")} to create (${r.d.filter((x) => x.kind === "create" && x.row.active).length} active, ${r.d.filter((x) => x.kind === "create" && !x.row.active).length} inactive) · ${n("already")} already there · ${n("blocked")} blocked`);
  for (const x of r.d) console.log(`  ${x.kind.toUpperCase()} ${x.row.id} · ${x.row.title} · ${x.row.payload.teile.map((t) => t.items.length).join("/")} items · ${x.row.timeLimitSeconds / 60} min${x.kind === "blocked" ? ` · ${x.reason}` : ""}${!x.row.active ? ` · INACTIVE (clips not checked: ${x.row.failedClips.length})` : ""}`);
  console.log("active GoetheItem rows per level × module, before → after:");
  for (const k of [...new Set([...Object.keys(r.before), ...Object.keys(r.after)])].sort()) console.log(`  ${k}: ${r.before[k] ?? 0} → ${r.after[k] ?? 0}`);
  const tot = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  console.log(`  total active: ${tot(r.before)} → ${tot(r.after)} (rows in the table: ${r.live.length} → ${r.live.length + n("create")})`);
  console.log(`UPDATES NEEDING THE OWNER'S GREEN (NOT run by this script): ${r.updates.length} live Modelltests stored out of the official format`);
  for (const u of r.updates) console.log(`  UPDATE ${u.id} · ${u.title} · ${u.change} · attempts on it: ${u.scoredAttempts}`);
}

export async function write(tx: Pick<PrismaClient, "$executeRaw">, d: Decision[]) {
  const creates = d.filter((x): x is Extract<Decision, { kind: "create" }> => x.kind === "create");
  if (!creates.length) return 0;
  const values = Prisma.join(creates.map(({ row: r }) => Prisma.sql`(${r.id}::text, ${r.level}::text::"GoetheLevel", ${r.module}::text::"GoetheModule", ${r.taskType}::text::"GoetheTaskType", ${r.title}::text, ${r.prompt}::text, ${JSON.stringify(r.payload)}::jsonb, ${r.difficulty}::text::"GoetheDifficulty", ${r.guidanceNote}::text, ${r.timeLimitSeconds}::int, ${r.topicTag}::text, ${r.active}::boolean)`));
  const n = await tx.$executeRaw`INSERT INTO "GoetheItem" ("id", "level", "module", "taskType", "title", "prompt", "payload", "difficulty", "guidanceNote", "timeLimitSeconds", "topicTag", "active") VALUES ${values}`;
  if (n !== creates.length) throw new Error(`the insert added ${n} rows, expected ${creates.length}: rolled back`);
  return n;
}

export async function run(db: PrismaClient, opts: { write: boolean; yes: boolean }): Promise<number> {
  const r = await plan(db);
  report(r);
  if (!opts.write) { console.log("DRY RUN: nothing written."); return 0; }
  if (!opts.yes) { console.log("NOT WRITTEN: the write needs --yes-insert as well."); return 1; }
  if (r.d.some((x) => x.kind === "blocked")) { console.log("NOT WRITTEN: a row is blocked (see above)."); return 1; }
  const started = Date.now();
  await db.$transaction(async (tx) => {
    const again = await plan(tx as unknown as Db); // the plan is made again INSIDE the transaction
    const n = await write(tx as unknown as PrismaClient, again.d);
    console.log(`  inserted ${n} rows; committing…`);
  }, TX_LIMITS);
  console.log(`committed after ${Math.round((Date.now() - started) / 1000)} s`);
  const back = await plan(db);
  const left = back.d.filter((x) => x.kind === "create").length, bl = back.d.filter((x) => x.kind === "blocked").length;
  console.log(`READBACK: pack-mock rows in place ${back.d.filter((x) => x.kind === "already").length} of ${back.target.length}; blocked ${bl}; left ${left}.`);
  return left === 0 && bl === 0 ? 0 : 1;
}

if (process.argv[1] && /apply-rr482\.ts$/.test(process.argv[1])) {
  const db = prisma443();
  run(db, { write: process.argv.includes("--write"), yes: process.argv.includes("--yes-insert") })
    .then((code) => { process.exitCode = code; })
    .catch((e) => { console.error(`STOPPED: ${String((e as Error)?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[url hidden]").slice(0, 800)}`); process.exitCode = 1; })
    .finally(() => db.$disconnect());
}
