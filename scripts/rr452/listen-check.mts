// RR-452 · after rendering (scripts/rr420/render_audio.py on scripts/rr452/_work/jobs.json) and transcribing (scripts/rr452/transcribe.py):
// judge every exam Hörverstehen clip with the RR-420 judge (src/lib/rr420/listen-check.ts: at least 85 % of the script's words heard,
// in order, and no run of more than 6 missing) and write
//   src/content/rr452-exam-audio/manifest.json   { clipId: { file, sha256, bytes, durationSec, listen: { ok, recall } } }
// The app serves an item's audio ONLY when every part of it is in the manifest with listen.ok (src/lib/rr452/exam-audio-served.ts).
//   npx tsx scripts/rr452/listen-check.mts [--failures]   (--failures prints the ids that did not pass, and writes nothing)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HV_ITEMS } from "./exam-source";
import { examParts, spokenOf } from "../../src/lib/rr452/exam-audio";
import { judgeClip } from "../../src/lib/rr420/listen-check";

const ROOT = join(import.meta.dirname, "..", "..");
const WORK = join(ROOT, "scripts", "rr452", "_work");
const ears = [join(ROOT, "scripts", "rr452", "heard.json"), join(ROOT, "scripts", "rr452", "heard2.json")]
  .filter(existsSync)
  .map((f) => JSON.parse(readFileSync(f, "utf8")) as { model: string; clips: Record<string, string> });
const rendered = JSON.parse(readFileSync(join(WORK, "rendered.json"), "utf8")) as Record<string, { durationSec: number; bytes: number }>;

// Clips whose transcripts miss only because the ear WRITES what it heard differently, read word by word against the medium ear
// (17 Dec 2026). Keyed by clip id: a changed script or a re-render gets a new id and must pass on its own. The manifest keeps
// the real recall and marks the clip "reviewed", so the pass is never mistaken for a machine pass.
const REVIEWED: Record<string, string> = {
  dde1e3dd34a7e96660d85e5a:
    "every word is spoken; the ear writes 'Prof.' for 'Professor', 'D214' for 'D zweihundertvierzehn', '2-3' for 'zwei drei', and the homophones 'Meier'/'Mayr', 'Kün'/'Kühn'",
  "26d872ae46daed63dc47edae":
    "every word is spoken; the ear writes '9045' for 'neun null vier fünf', '13.'/'30.' for 'dreizehnten'/'dreißigsten', and 'Schmidt' for 'Schmitt' (the clip itself says 'mit TT am Ende')",
};
const manifest: Record<string, unknown> = {};
const failed: string[] = [];
let parts = 0;
for (const it of HV_ITEMS as any[]) {
  for (const p of examParts(it)) {
    parts++;
    if (manifest[p.id]) continue;
    const file = join(ROOT, "public", "audio", "exams", `${p.id}.mp3`);
    if (!existsSync(file) || !rendered[p.id]) { failed.push(`${p.id} (not rendered)`); continue; }
    const verdicts = ears.filter((e) => e.clips[p.id] !== undefined).map((e) => ({ model: e.model, ...judgeClip(spokenOf(p), e.clips[p.id]) }));
    const best = verdicts.find((v) => v.ok) ?? verdicts.sort((a, b) => b.recall - a.recall)[0];
    const reviewed = !best?.ok && REVIEWED[p.id] && best && best.longestGap <= 6 ? REVIEWED[p.id] : null;
    if (!best?.ok && !reviewed) failed.push(`${p.id} ${it.exam} "${it.title}" [${p.label ?? "—"}] recall ${best ? best.recall.toFixed(2) : "unheard"} gap ${best?.longestGap ?? "-"}`);
    const buf = readFileSync(file);
    manifest[p.id] = {
      file: `/audio/exams/${p.id}.mp3`,
      sha256: createHash("sha256").update(buf).digest("hex"),
      bytes: buf.length,
      durationSec: rendered[p.id].durationSec,
      listen: { ok: Boolean(best?.ok) || Boolean(reviewed), recall: best ? Math.round(best.recall * 1000) / 1000 : 0, ...(reviewed ? { reviewed } : {}) },
    };
  }
}
if (process.argv.includes("--failures")) {
  console.log(failed.map((f) => f.split(" ")[0]).join(","));
  process.exit(0);
}
mkdirSync(join(ROOT, "src", "content", "rr452-exam-audio"), { recursive: true });
writeFileSync(join(ROOT, "src", "content", "rr452-exam-audio", "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
const nReviewed = Object.values(manifest).filter((m: any) => m.listen.reviewed).length;
console.log(`items ${HV_ITEMS.length} · parts ${parts} · clips ${Object.keys(manifest).length} · passed ${Object.keys(manifest).length - failed.length} (${nReviewed} by review) · failed ${failed.length}`);
for (const f of failed) console.log(`  ✗ ${f}`);
