// RR-482 round 3 · writes src/content/rr482c/read-aloud.json from the rendered clips: { clips: { <title>: { id, voice, rate, bytes,
// durationSec, sha256 } } }. A question gets an entry only when its file exists, is non-empty and was rendered for exactly its text.
//   npx tsx scripts/rr482c/build-read-aloud-manifest.mts
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readAloudId } from "../../src/lib/rr482c/read-aloud";

const ROOT = join(import.meta.dirname, "..", "..");
const WORK = join(ROOT, "scripts", "rr482c", "_work");
type Job = { key: string; id: string; file: string; voice: string; rate: string; text: string };
const jobs = JSON.parse(readFileSync(join(WORK, "jobs.json"), "utf8")) as Job[];
const rendered = JSON.parse(readFileSync(join(WORK, "rendered.json"), "utf8")) as Record<string, { bytes: number; durationSec: number; voice: string }>;
const clips: Record<string, unknown> = {};
let bytes = 0, secs = 0;
const missing: string[] = [];
for (const j of jobs) {
  const file = join(ROOT, "public", "audio", "einb", `${j.id}.mp3`);
  const r = rendered[j.id];
  if (!r || !existsSync(file) || statSync(file).size === 0 || readAloudId(j.text, j.voice, j.rate) !== j.id || r.voice !== j.voice) { missing.push(j.key); continue; }
  const buf = readFileSync(file);
  clips[j.key] = { id: j.id, voice: j.voice, rate: j.rate, bytes: buf.length, durationSec: r.durationSec, sha256: createHash("sha256").update(buf).digest("hex") };
  bytes += buf.length; secs += r.durationSec;
}
writeFileSync(join(ROOT, "src", "content", "rr482c", "read-aloud.json"), JSON.stringify({ voice: "de-DE-KatjaNeural (Edge, free)", clips }, null, 1) + "\n");
console.log(`manifest: ${Object.keys(clips).length} of ${jobs.length} questions · ${(bytes / 1e6).toFixed(1)} MB · ${(secs / 60).toFixed(1)} min${missing.length ? ` · MISSING ${missing.length}: ${missing.slice(0, 10).join(", ")}` : ""}`);
process.exit(missing.length ? 1 : 0);
