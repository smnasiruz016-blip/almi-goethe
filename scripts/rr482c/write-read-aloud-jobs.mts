// RR-482 round 3 · the render jobs for the read-aloud clips: one per catalogue question (460), from the same rows the apply script writes.
//   npx tsx scripts/rr482c/write-read-aloud-jobs.mts  → scripts/rr482c/_work/jobs.json
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { katalogRows } from "../../src/lib/rr482b/katalog";
import { READ_ALOUD_RATE, READ_ALOUD_VOICE, readAloudId, readAloudText } from "../../src/lib/rr482c/read-aloud";

const ROOT = join(import.meta.dirname, "..", "..");
const jobs = katalogRows().map((r) => {
  const q = r.payload.questions[0];
  const text = readAloudText(q.stem, q.options.map((o) => o.text));
  const id = readAloudId(text);
  return { key: r.title, id, file: join(ROOT, "public", "audio", "einb", `${id}.mp3`), voice: READ_ALOUD_VOICE, rate: READ_ALOUD_RATE, text };
});
if (new Set(jobs.map((j) => j.id)).size !== jobs.length) throw new Error("two questions share one clip id");
mkdirSync(join(ROOT, "scripts", "rr482c", "_work"), { recursive: true });
writeFileSync(join(ROOT, "scripts", "rr482c", "_work", "jobs.json"), JSON.stringify(jobs, null, 1));
console.log(`jobs: ${jobs.length} clips · ${jobs.reduce((n, j) => n + j.text.length, 0)} characters · voice ${READ_ALOUD_VOICE} · rate ${READ_ALOUD_RATE}`);
