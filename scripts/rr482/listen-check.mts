// RR-482 · judge every rendered pack-mock clip with the RR-420 listen check (src/lib/rr420/listen-check.ts) and write
//   src/content/rr482-audio/manifest.json   { clipId: { file, sha256, bytes, durationSec, voices, listen: { ok, recall } } }
// Ears: scripts/rr482/_work/transcripts.<model>.part*.json, offline faster-whisper (base for every clip on a busy machine, then small /
// medium as second ears for the clips the first did not pass). A clip passes when ANY ear hears it with the RR-420 thresholds.
// The app serves a clip ONLY when the manifest says listen.ok.
//   npx tsx scripts/rr482/listen-check.mts [--first-ear-failures]
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { judgeClip } from "../../src/lib/rr420/listen-check";

const ROOT = join(import.meta.dirname, "..", "..");
const WORK = join(ROOT, "scripts", "rr482", "_work");
type Job = { key: string; id: string; file: string; rate: string; lines: { voice: string; text: string }[] };
const jobs = JSON.parse(readFileSync(join(WORK, "jobs.json"), "utf8")) as Job[];
const rendered = existsSync(join(WORK, "rendered.json")) ? (JSON.parse(readFileSync(join(WORK, "rendered.json"), "utf8")) as Record<string, { durationSec: number; bytes: number }>) : {};
const ear = (model: string) => {
  const out: Record<string, string> = {};
  for (const f of readdirSync(WORK)) if (f.startsWith(`transcripts.${model}.part`)) for (const [k, v] of Object.entries((JSON.parse(readFileSync(join(WORK, f), "utf8")) as { clips: Record<string, string | null> }).clips)) if (typeof v === "string") out[k] = v;
  return out;
};
const EARS = ["base", "small", "medium"].map((m) => ({ m, h: ear(m) }));
const text = (j: Job) => j.lines.map((l) => l.text).join("\n");

if (process.argv.includes("--first-ear-failures")) {
  console.log(jobs.filter((j) => !EARS.some((e) => e.h[j.id] !== undefined && judgeClip(text(j), e.h[j.id]).ok)).map((j) => j.id).join(","));
  process.exit(0);
}

const manifest: Record<string, unknown> = {};
let pass = 0, fail = 0;
for (const j of jobs) {
  const heard = EARS.filter((e) => e.h[j.id] !== undefined).map((e) => ({ ...judgeClip(text(j), e.h[j.id]), ear: e.m }));
  const best = heard.find((x) => x.ok) ?? heard.sort((x, y) => y.recall - x.recall)[0];
  const ok = !!best?.ok && existsSync(j.file);
  if (ok) pass++; else { fail++; console.log(`FAIL ${j.key} (${j.id}) recall ${best?.recall ?? "-"} gap ${best?.longestGap ?? "-"}`); }
  if (!existsSync(j.file)) continue;
  const buf = readFileSync(j.file);
  manifest[j.id] = {
    file: `audio/rr482/${j.id}.mp3`, sha256: createHash("sha256").update(buf).digest("hex"), bytes: buf.length, durationSec: rendered[j.key]?.durationSec ?? 0,
    voices: [...new Set(j.lines.map((l) => l.voice))], listen: { ok, recall: best?.recall ?? 0 },
  };
}
writeFileSync(join(ROOT, "src", "content", "rr482-audio", "manifest.json"), JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + "\n");
const mins = Object.values(rendered).reduce((n, r) => n + r.durationSec, 0) / 60;
console.log(`listen check: ${pass} passed, ${fail} failed, of ${jobs.length} clips · rendered audio ${mins.toFixed(1)} min`);
