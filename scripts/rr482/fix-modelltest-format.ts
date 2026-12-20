// RR-482 round 2 · the owner's GREEN (20 Dec 2026): store the 15 live RR-420 Modelltests in the official format the site already shows.
//   node <run-apply.mjs> almi-goethe <worktree> scripts/rr482/fix-modelltest-format.ts                       dry run: lists every row, writes nothing
//   node <run-apply.mjs> almi-goethe <worktree> scripts/rr482/fix-modelltest-format.ts --write --yes-update  the write: before-image file, ONE transaction, readback
// The new payload of each row is officialOrder(live payload): B2 Lesen Teil 2/3 in the official order (item ids kept), B2 Hören Teil 2
// "zweimal hören", A2 Hören Teil 2 "einmal hören". Only `payload` changes. A row that is already in the official form is left alone, so a
// second run does nothing. Reaches the database only through prisma443() (Neon, port 443).
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { PrismaClient } from "@prisma/client";
import { isModelltest, MT_TOPIC } from "../../src/lib/rr420/format";
import { officialOrder } from "../../src/lib/rr420/modelltest";
import { sameJson } from "../../src/lib/rr420/plan";
import { formatUpdates, type LiveRow } from "../../src/lib/rr482/plan";
import type { MtPayload } from "../../src/lib/rr420/content";
import { prisma443, TX_LIMITS } from "../rr420/db-443";

type Db = Pick<PrismaClient, "goetheItem">;
const EXPECTED = 15;

async function liveRows(db: Db): Promise<LiveRow[]> {
  return (await db.goetheItem.findMany({
    where: { topicTag: MT_TOPIC },
    select: { id: true, level: true, module: true, taskType: true, title: true, prompt: true, payload: true, topicTag: true, timeLimitSeconds: true, active: true },
    orderBy: { id: "asc" },
  })) as unknown as LiveRow[];
}

export function changes(live: LiveRow[]) {
  const listed = formatUpdates(live);
  return listed.map((u) => {
    const l = live.find((x) => x.id === u.id)!;
    if (!isModelltest(l.payload)) throw new Error(`${u.id}: not a Modelltest payload`);
    return { id: u.id, title: u.title, change: u.change, before: l.payload as MtPayload, after: officialOrder(l.payload as MtPayload) };
  });
}

async function main() {
  const write = process.argv.includes("--write"), yes = process.argv.includes("--yes-update");
  const outArg = process.argv.find((a) => a.startsWith("--before-image="));
  const db = prisma443();
  try {
    const live = await liveRows(db);
    const c = changes(live);
    console.log(`RR-482 Modelltest format fix · ${live.length} Modelltest rows read · ${c.length} to UPDATE (payload only)`);
    for (const x of c) console.log(`  UPDATE ${x.id} · ${x.title} · ${x.change}`);
    if (!write) { console.log("DRY RUN: nothing written."); return 0; }
    if (!yes) { console.log("NOT WRITTEN: the write needs --yes-update as well."); return 1; }
    if (c.length !== EXPECTED) { console.log(`NOT WRITTEN: ${c.length} rows to change, the owner's GREEN named ${EXPECTED}.`); return 1; }
    if (!outArg) { console.log("NOT WRITTEN: give --before-image=<file> (the rollback copy)."); return 1; }
    const file = outArg.slice("--before-image=".length);
    if (existsSync(file)) { console.log(`NOT WRITTEN: ${file} exists already (never overwrite a before-image).`); return 1; }
    mkdirSync(dirname(file), { recursive: true });
    const before = live.filter((l) => c.some((x) => x.id === l.id));
    writeFileSync(file, JSON.stringify({ what: "RR-482 round 2 · before-image of the 15 GoetheItem rows whose payload the format fix changes", takenAt: new Date().toISOString(), rows: before }, null, 1));
    console.log(`before-image: ${before.length} rows saved`);
    const started = Date.now();
    await db.$transaction(async (tx) => {
      const again = changes(await liveRows(tx as unknown as Db)); // decided again INSIDE the transaction
      if (again.length !== c.length || again.some((x, i) => x.id !== c[i].id || !sameJson(x.before, c[i].before))) throw new Error("the rows changed since the dry run: rolled back");
      for (const x of again) {
        const r = await (tx as unknown as Db).goetheItem.updateMany({ where: { id: x.id }, data: { payload: x.after as object } });
        if (r.count !== 1) throw new Error(`${x.id}: updated ${r.count} rows: rolled back`);
      }
      console.log(`  updated ${again.length} rows; committing…`);
    }, TX_LIMITS);
    console.log(`committed after ${Math.round((Date.now() - started) / 1000)} s`);
    const back = await liveRows(db);
    let ok = 0;
    for (const x of c) {
      const l = back.find((b) => b.id === x.id);
      const good = !!l && sameJson(l.payload, x.after) && l.title === x.title;
      if (good) ok++; else console.log(`  READBACK MISMATCH ${x.id}`);
    }
    const still = changes(back).length;
    const others = back.filter((b) => !c.some((x) => x.id === b.id));
    const othersSame = others.every((o) => sameJson(o.payload, live.find((l) => l.id === o.id)?.payload));
    console.log(`READBACK: ${ok} of ${c.length} rows equal the intended payload; ${still} still out of format; other Modelltest rows unchanged: ${othersSame ? "yes" : "NO"} (${others.length})`);
    return ok === c.length && still === 0 && othersSame ? 0 : 1;
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] && /fix-modelltest-format\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => { process.exitCode = code; })
    .catch((e) => { console.error(`STOPPED: ${String((e as Error)?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[url hidden]").slice(0, 800)}`); process.exitCode = 1; });
}
