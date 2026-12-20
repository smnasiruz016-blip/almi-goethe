// RR-482 · the render jobs for every pack-mock Hören clip (each text with the pack's own voices + each Teil's spoken instruction).
//   npx tsx scripts/rr482/write-jobs.mts  → scripts/rr482/_work/jobs.json
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PACK_MOCKS, buildPackMock, packMockId } from "../../src/lib/rr482/pack-mocks";
import { rr482Clip, RR482_VOICES } from "../../src/lib/rr482/audio";
import { productiveOf } from "../../src/lib/rr482/pack-productive";

const ROOT = join(import.meta.dirname, "..", "..");
const jobs: { key: string; id: string; file: string; rate: string; lines: { voice: string; text: string }[] }[] = [];
const seen = new Set<string>();
for (const r of PACK_MOCKS) {
  const p = buildPackMock(r, "hoeren");
  for (const t of p.teile) {
    const all = [...(t.intro ? [{ key: `${packMockId(r, "hoeren")}-teil${t.n}-intro`, lines: t.intro }] : []), ...t.texts.map((x, i) => ({ key: `${packMockId(r, "hoeren")}-teil${t.n}-text${i + 1}`, lines: x.spoken ?? [] }))];
    for (const a of all) {
      for (const l of a.lines) if (!(RR482_VOICES as readonly string[]).includes(l.voice)) throw new Error(`${a.key}: voice ${l.voice} is not on the RR-482 list`);
      const c = rr482Clip(a.lines);
      if (seen.has(c.id)) continue; // the same instruction in several mocks is rendered once
      seen.add(c.id);
      jobs.push({ key: a.key, id: c.id, file: join(ROOT, "public", "audio", "rr482", `${c.id}.mp3`), rate: c.rate, lines: a.lines });
    }
  }
}
// the Sprechen model conversations and talks (heard after the learner has spoken)
for (const r of PACK_MOCKS) {
  productiveOf(r).sprechen.models.forEach((m, i) => {
    for (const l of m.lines) if (!(RR482_VOICES as readonly string[]).includes(l.voice)) throw new Error(`voice ${l.voice}`);
    const c = rr482Clip(m.lines);
    if (seen.has(c.id)) return;
    seen.add(c.id);
    jobs.push({ key: `${packMockId(r, "hoeren").replace("-hoeren", "")}-sprechen-model${i + 1}`, id: c.id, file: join(ROOT, "public", "audio", "rr482", `${c.id}.mp3`), rate: c.rate, lines: m.lines });
  });
}
mkdirSync(join(ROOT, "scripts", "rr482", "_work"), { recursive: true });
writeFileSync(join(ROOT, "scripts", "rr482", "_work", "jobs.json"), JSON.stringify(jobs, null, 1));
const chars = jobs.reduce((n, j) => n + j.lines.reduce((m, l) => m + l.text.length, 0), 0);
console.log(`jobs: ${jobs.length} clips · ${jobs.reduce((n, j) => n + j.lines.length, 0)} lines · ${chars} characters`);
console.log(`voices: ${[...new Set(jobs.flatMap((j) => j.lines.map((l) => l.voice)))].sort().join(", ")}`);
