// RR-452 · writes scripts/rr452/_work/jobs.json for scripts/rr420/render_audio.py and the transcriber: one entry per distinct clip of
// the exam engines' 113 Hörverstehen items (src/lib/rr452/exam-audio.ts decides the parts, the voices and what is spoken), plus
// _work/parts.txt, a readable list of every part (heading, voice, pitch, first words) to check by eye that no label is spoken.
//   npx tsx scripts/rr452/write-jobs.mts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HV_ITEMS } from "./exam-source";
import { examParts } from "../../src/lib/rr452/exam-audio";

const ROOT = join(import.meta.dirname, "..", "..");
const WORK = join(ROOT, "scripts", "rr452", "_work");
const jobs: { key: string; file: string; lines: { text: string; voice: string; pitch: string | null }[] }[] = [];
const review: string[] = [];
const seen = new Set<string>();
let parts = 0;
for (const it of HV_ITEMS as any[]) {
  const ps = examParts(it);
  if (!ps.length) throw new Error(`${it.exam} "${it.title}": no listening text`);
  review.push(`### ${it.exam} · ${it.taskType} · ${it.title}`);
  for (const p of ps) {
    parts++;
    review.push(`  [${p.label ?? "—"}] ${p.id}`);
    for (const l of p.lines) review.push(`    ${l.voice.replace("de-DE-", "").replace("Neural", "")}${l.pitch ? ` ${l.pitch}` : ""}: ${l.text.slice(0, 90)}`);
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    jobs.push({ key: p.id, file: join(ROOT, "public", "audio", "exams", `${p.id}.mp3`), lines: p.lines });
  }
}
mkdirSync(WORK, { recursive: true });
writeFileSync(join(WORK, "jobs.json"), JSON.stringify(jobs, null, 1));
writeFileSync(join(WORK, "parts.txt"), review.join("\n"));
const chars = jobs.reduce((n, j) => n + j.lines.reduce((m, l) => m + l.text.length, 0), 0);
console.log(`items ${HV_ITEMS.length} · parts ${parts} · distinct clips ${jobs.length} · lines ${jobs.reduce((n, j) => n + j.lines.length, 0)} · characters ${chars}`);
console.log(`voices: ${[...new Set(jobs.flatMap((j) => j.lines.map((l) => `${l.voice}${l.pitch ? " " + l.pitch : ""}`)))].sort().join(", ")}`);
