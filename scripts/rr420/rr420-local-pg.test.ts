// RR-420 · the owner's run, for real, against a LOCAL Postgres (never production), with the owner's EXACT client (prisma443(): Prisma +
// @prisma/adapter-neon + the Neon serverless driver over a WebSocket, IPv4 only; here the WebSocket goes to a local proxy instead of
// Neon's port-443 endpoint). The database is built with this repo's own migrations and filled with the 28 Nov production export of
// GoetheItem (395 rows, their own ids). RR-420 has NO migration. States:
//   A. production as exported: fresh dry run, "no YES → nothing written", the write (one transaction), the readback, a second dry run;
//   C. one RR-420 id already live with different content (drift): that row is BLOCKED and left as it is; --expect-fresh stops (exit 2).
// Plus: the deploy before the write inserts nothing (seed:prod's append.ts, dry, finds 0 to insert: the RR-420 rows are not in it).
// Every process is hidden and none is detached (windowsHide, no detached:true). Needs PostgreSQL binaries (PG_BIN) and the export.
//   npx tsx scripts/rr420/rr420-local-pg.test.ts
import { spawnSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { PrismaClient, type Prisma } from "@prisma/client";
import { neonConfig } from "@neondatabase/serverless";
import { prisma443 } from "./db-443";
import { run } from "./apply-rr420";
import { startWsTcpProxy } from "./ws-tcp-proxy";

const PG_BIN = process.env.PG_BIN ?? "C:\\Program Files\\PostgreSQL\\18\\bin";
const EXPORT = process.env.RR420_EXPORT ?? "C:\\Projects\\_handoffs\\factory\\AlmiGoethe\\DB_GOETHE_EXPORT.json";
const exe = (n: string) => join(PG_BIN, process.platform === "win32" ? `${n}.exe` : n);
if (!existsSync(exe("initdb")) || !existsSync(EXPORT)) { console.log(`SKIPPED — no PostgreSQL binaries at ${PG_BIN} or no export at ${EXPORT}`); process.exit(0); }

const PORT = 56100 + Math.floor(Math.random() * 300);
const DIR = mkdtempSync(join(tmpdir(), "rr420pg-"));
const sh = (cmd: string, args: string[], env: Record<string, string> = {}) => {
  const r = spawnSync(cmd, args, { windowsHide: true, encoding: "utf8", env: { ...process.env, ...env }, shell: false });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr || r.stdout}`);
  return r.stdout;
};
const psql = (db: string, sql: string) => sh(exe("psql"), ["-h", "127.0.0.1", "-p", String(PORT), "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql], { PGCLIENTENCODING: "UTF8" }).trim();
const local = (db: string) => `postgresql://postgres@127.0.0.1:${PORT}/${db}`;
type Row = { id: string; level: string; module: string; taskType: string; title: string; prompt: string; payload: unknown; difficulty: string; guidanceNote: string | null; timeLimitSeconds: number; topicTag: string; active: boolean; createdAt: string };
const EX = (JSON.parse(readFileSync(EXPORT, "utf8")) as { goethe: Row[] }).goethe;

async function fill(db: string) {
  const c = new PrismaClient({ datasources: { db: { url: local(db) } } });
  await c.goetheItem.createMany({ data: EX.map((r) => ({ ...r, level: r.level as never, module: r.module as never, taskType: r.taskType as never, difficulty: r.difficulty as never, payload: r.payload as Prisma.InputJsonValue, createdAt: new Date(r.createdAt) })) });
  await c.$disconnect();
}
async function capture(f: () => Promise<number>): Promise<{ code: number; out: string }> {
  const lines: string[] = [], log = console.log;
  console.log = (...a: unknown[]) => { lines.push(a.map(String).join(" ")); };
  try { return { code: await f(), out: lines.join("\n") }; } finally { console.log = log; }
}

let pg: ReturnType<typeof spawn> | null = null;
let pass = 0, fail = 0;
const transcript: string[] = [];
(async () => {
  const t = async (name: string, f: () => Promise<void>) => { try { await f(); pass++; console.log(`  PASS  ${name}`); } catch (e) { fail++; console.log(`  FAIL  ${name}\n        ${String((e as Error).message).split("\n").slice(0, 12).join("\n        ")}`); } };
  try {
    sh(exe("initdb"), ["-D", DIR + "/data", "-U", "postgres", "-A", "trust", "-E", "UTF8"]);
    pg = spawn(exe("postgres"), ["-D", DIR + "/data", "-p", String(PORT), "-c", "listen_addresses=127.0.0.1"], { windowsHide: true, stdio: "ignore" });
    for (let i = 0; i < 60; i++) { if (spawnSync(exe("pg_isready"), ["-h", "127.0.0.1", "-p", String(PORT)], { windowsHide: true }).status === 0) break; await new Promise((r) => setTimeout(r, 500)); }
    psql("postgres", "CREATE DATABASE rr420a");
    sh(process.execPath, [join("node_modules", "prisma", "build", "index.js"), "migrate", "deploy"], { DATABASE_URL: local("rr420a"), DATABASE_URL_UNPOOLED: local("rr420a") });
    await fill("rr420a");
    psql("postgres", "CREATE DATABASE rr420c TEMPLATE rr420a");
    {
      // (a Prisma client, not psql: a Windows command line cannot carry the "·" of the title)
      const d = new PrismaClient({ datasources: { db: { url: local("rr420c") } } });
      await d.goetheItem.create({ data: { id: "rr420-a1-t1-lesen", level: "A1", module: "LESEN", taskType: "LESEN_DETAIL", title: "A1 · Modelltest 1 · Lesen", prompt: "edited", payload: { format: "goethe-modelltest-v1", teile: [] }, difficulty: "CORE", timeLimitSeconds: 0, topicTag: "modelltest", active: true } });
      await d.$disconnect();
    }

    await t("the deploy before the write inserts nothing: seed:prod's append.ts (dry) finds 0 to insert", async () => {
      const r = spawnSync(process.execPath, [join("node_modules", "tsx", "dist", "cli.mjs"), join("scripts", "seed", "append.ts"), "--dry"], { windowsHide: true, encoding: "utf8", env: { ...process.env, DATABASE_URL: local("rr420a"), DATABASE_URL_UNPOOLED: local("rr420a") } });
      assert.match(r.stdout, /to insert: 0/, r.stdout + r.stderr);
      assert.equal(psql("rr420a", `SELECT count(*) FROM "GoetheItem" WHERE id LIKE 'rr420-%'`), "0");
    });

    const proxy = await startWsTcpProxy(PORT);
    const owners = (db: string) => {
      const c = prisma443(`postgresql://postgres@ep-local-rr420.neon.tech/${db}`);
      neonConfig.useSecureWebSocket = false;
      neonConfig.wsProxy = () => `127.0.0.1:${proxy.port}/v2`;
      return c;
    };

    const a = owners("rr420a");
    await t("A · fresh dry run: 60 to create, 0 blocked, nothing written", async () => {
      const r = await capture(() => run(a, { apply: false, yes: false, expectFresh: true }));
      transcript.push("### A · dry run (--expect-fresh)", r.out);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /Modelltest rows: 60 in the content · 60 to create \(60 active, 0 inactive\) · 0 already there · 0 blocked/);
      assert.match(r.out, /live Hören items whose clip failed the listen check: 0 to make inactive/);
      assert.equal(psql("rr420a", `SELECT count(*) FROM "GoetheItem"`), "395");
    });
    await t("A · --apply without RR420_CONFIRM=YES writes nothing", async () => {
      const r = await capture(() => run(a, { apply: true, yes: false }));
      assert.equal(r.code, 1); assert.match(r.out, /NOT WRITTEN/);
      assert.equal(psql("rr420a", `SELECT count(*) FROM "GoetheItem"`), "395");
    });
    await t("A · the write: one transaction, readback blocked 0, left to do 0; 395 → 455 rows; no other row changed", async () => {
      const beforeHash = psql("rr420a", `SELECT md5(string_agg(id||active::text||md5(payload::text)||title, ',' ORDER BY id)) FROM "GoetheItem"`);
      const r = await capture(() => run(a, { apply: true, yes: true }));
      transcript.push("### A · the write (RR420_CONFIRM=YES, --apply)", r.out);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /blocked 0, left to do 0/);
      assert.equal(psql("rr420a", `SELECT count(*) FROM "GoetheItem"`), "455");
      assert.equal(psql("rr420a", `SELECT count(*) FROM "GoetheItem" WHERE id LIKE 'rr420-%' AND active AND "topicTag" = 'modelltest'`), "60");
      assert.equal(psql("rr420a", `SELECT md5(string_agg(id||active::text||md5(payload::text)||title, ',' ORDER BY id)) FROM "GoetheItem" WHERE id NOT LIKE 'rr420-%'`), beforeHash);
    });
    await t("A · a second dry run finds nothing to do", async () => {
      const r = await capture(() => run(a, { apply: false, yes: false }));
      transcript.push("### A · second dry run", r.out);
      assert.match(r.out, /0 to create .* 60 already there · 0 blocked/);
    });
    await a.$disconnect();

    const c = owners("rr420c");
    await t("C · drift: --expect-fresh stops (exit 2) and writes nothing", async () => {
      const r = await capture(() => run(c, { apply: false, yes: false, expectFresh: true }));
      assert.equal(r.code, 2, r.out); assert.match(r.out, /BLOCKED rr420-a1-t1-lesen/);
    });
    await t("C · drift: the write leaves the drifted row as it is (BLOCKED) and writes the other 59", async () => {
      const r = await capture(() => run(c, { apply: true, yes: true }));
      assert.equal(r.code, 1, r.out);
      assert.equal(psql("rr420c", `SELECT prompt FROM "GoetheItem" WHERE id = 'rr420-a1-t1-lesen'`), "edited");
      assert.equal(psql("rr420c", `SELECT count(*) FROM "GoetheItem" WHERE id LIKE 'rr420-%'`), "60");
    });
    await c.$disconnect();
    proxy.server.close();
  } catch (e) {
    fail++; console.log(`  FAIL  setup: ${String((e as Error).message).slice(0, 600)}`);
  } finally {
    // stop our own server: pg_ctl stop on OUR data folder (shuts its child processes down cleanly), then our PID if it is still there
    if (pg?.pid) {
      spawnSync(exe("pg_ctl"), ["stop", "-D", DIR + "/data", "-m", "fast", "-w"], { windowsHide: true });
      if (pg.exitCode === null) pg.kill();
      await new Promise((r) => setTimeout(r, 1000));
    }
    try { rmSync(DIR, { recursive: true, force: true }); } catch { /* a locked file is left for the OS to clean */ }
    if (transcript.length) (await import("node:fs")).writeFileSync(join("scripts", "rr420", "local-pg-run.txt"), transcript.join("\n") + "\n");
    console.log(`RR-420 local-pg: ${pass} pass, ${fail} fail`);
    process.exit(fail ? 1 : 0);
  }
})();
