// RR-482 round 3 · the read-aloud clips of the 460 catalogue questions (no database, no network).
//   npx tsx scripts/rr482c/read-aloud.test.mts
//   A1 every catalogue row (the rows the apply script writes) has a manifest entry rendered for exactly its text, so the learner's
//      copy (toClient) carries a clip URL for all 460
//   A2 every manifest file is in public/audio/einb with the recorded size and sha256; no other file lies there
//   A3 one free Edge de-DE voice per question, recorded; total size within the budget (static files, never inside a function)
//   A4 a changed question gets NO clip (the id is the hash of the spoken text) and the button draws nothing without a URL
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { katalogRows } from "../../src/lib/rr482b/katalog";
import { toClient } from "../../src/lib/rr482b/client-q";
import { READ_ALOUD_MANIFEST, readAloudId, readAloudText, readAloudUrl } from "../../src/lib/rr482c/read-aloud";

const DIR = join(process.cwd(), "public", "audio", "einb");
const BUDGET_MB = 80;
let passed = 0, failed = 0;
const t = (name: string, fn: () => void) => {
  try { fn(); passed++; console.log(`  PASS  ${name}`); }
  catch (e) { failed++; process.exitCode = 1; console.log(`  FAIL  ${name}\n        ${String((e as Error).message).split("\n")[0].slice(0, 400)}`); }
};
const rows = katalogRows();

t("A1 all 460 questions have a clip for exactly their text, and the learner's copy carries its URL", () => {
  const without = rows.filter((r) => !toClient({ title: r.title, section: r.section, payload: r.payload as never }).audio).map((r) => r.title);
  assert.equal(rows.length, 460);
  assert.deepEqual(without, [], `${without.length} without a clip: ${without.slice(0, 8).join(", ")}`);
});
t("A2 every clip file is there with its recorded size and sha256, and nothing else is in public/audio/einb", () => {
  const bad: string[] = [];
  for (const [title, e] of Object.entries(READ_ALOUD_MANIFEST)) {
    const f = join(DIR, `${e.id}.mp3`);
    if (!existsSync(f)) { bad.push(`${title}: no file`); continue; }
    const b = readFileSync(f);
    if (b.length !== e.bytes || createHash("sha256").update(b).digest("hex") !== e.sha256) bad.push(`${title}: size or sha256 differs`);
  }
  const ids = new Set(Object.values(READ_ALOUD_MANIFEST).map((e) => `${e.id}.mp3`));
  const extra = existsSync(DIR) ? readdirSync(DIR).filter((f) => !ids.has(f)) : [];
  assert.deepEqual([...bad, ...extra.map((f) => `extra file ${f}`)], []);
});
t(`A3 one free Edge de-DE voice per question, recorded; ${BUDGET_MB} MB at most in all`, () => {
  const es = Object.values(READ_ALOUD_MANIFEST);
  assert.ok(es.every((e) => /^de-DE-[A-Za-z]+Neural$/.test(e.voice) && e.durationSec > 1), "a clip without a de-DE Neural voice or with no length");
  const mb = es.reduce((n, e) => n + e.bytes, 0) / 1e6;
  assert.ok(mb <= BUDGET_MB, `${mb.toFixed(1)} MB`);
  const onDisk = existsSync(DIR) ? readdirSync(DIR).reduce((n, f) => n + statSync(join(DIR, f)).size, 0) / 1e6 : 0;
  console.log(`        ${es.length} clips · ${mb.toFixed(1)} MB (on disk ${onDisk.toFixed(1)} MB) · ${(es.reduce((n, e) => n + e.durationSec, 0) / 60).toFixed(0)} min · voices ${[...new Set(es.map((e) => e.voice))].join(", ")}`);
});
t("A4 a changed question gets no clip, and the button draws nothing without a URL", () => {
  const r = rows[0], q = r.payload.questions[0];
  const opts = q.options.map((o) => o.text);
  assert.ok(readAloudUrl(r.title, q.stem, opts), "the real question has a clip");
  assert.equal(readAloudUrl(r.title, `${q.stem} (geändert)`, opts), null);
  assert.equal(readAloudUrl(r.title, q.stem, [...opts.slice(0, 3), "eine andere Antwort"]), null);
  assert.equal(readAloudUrl("Katalog 999", q.stem, opts), null);
  assert.equal(readAloudId(readAloudText(q.stem, opts)), READ_ALOUD_MANIFEST[r.title].id);
  const btn = readFileSync("src/components/rr482c/ReadAloudButton.tsx", "utf8");
  assert.ok(/if \(!src \|\| state === "gone"\) return null;/.test(btn) && /onError=\{\(\) => setState\("gone"\)\}/.test(btn) && /preload="none"/.test(btn));
});
console.log(`\nRR-482c read-aloud: ${passed} passed, ${failed} failed`);
