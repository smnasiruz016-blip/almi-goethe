// RR-420 GZ-06 · writes scripts/rr420/_work/jobs.json for render_audio.py and transcribe.py (one entry per distinct clip file).
//   npx tsx scripts/rr420/write-jobs.mts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { audioJobs, WORK } from "./jobs";

const jobs = audioJobs();
const seen = new Map<string, string>();
const out: { key: string; file: string; lines: { text: string; voice: string; pitch: null }[] }[] = [];
for (const j of jobs) {
  if (seen.has(j.clip.id)) continue; // the same lines and voices = the same file
  seen.set(j.clip.id, j.key);
  out.push({ key: j.clip.id, file: j.file, lines: j.clip.lines.map((l) => ({ text: l.text, voice: l.voice, pitch: null })) });
}
mkdirSync(WORK, { recursive: true });
writeFileSync(join(WORK, "jobs.json"), JSON.stringify(out, null, 1));
const lines = out.reduce((n, j) => n + j.lines.length, 0);
const chars = out.reduce((n, j) => n + j.lines.reduce((m, l) => m + l.text.length, 0), 0);
console.log(`clips needed: ${jobs.length} (${jobs.filter((j) => j.source === "new").length} new, ${jobs.filter((j) => j.source === "live").length} live) · distinct files ${out.length} · lines ${lines} · characters ${chars}`);
const multi = jobs.filter((j) => j.clip.speakers.length > 1).length;
console.log(`clips with 2+ speakers: ${multi}; voices used: ${[...new Set(jobs.flatMap((j) => j.clip.lines.map((l) => l.voice)))].sort().join(", ")}`);
