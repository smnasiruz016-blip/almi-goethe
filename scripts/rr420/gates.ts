// RR-420 · the gates. Each returns its problems (empty = PASS); `npm run gate:rr420` runs them all and fails the build on any
// problem; scripts/rr420/sabotage-rr420.mts breaks each one on purpose and proves it turns RED, then GREEN after the restore.
// Every gate reads the source production consumes: the shipped content file, the built payloads, the app's own files, the clips.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { allProblems } from "../../src/lib/rr420/validate";
import { allModelltests, buildModelltest } from "../../src/lib/rr420/content";
import { sanitizeModelltest } from "../../src/lib/rr420/modelltest";
import { spokenText } from "../../src/lib/rr420/audio";
import { packProblems } from "../../src/lib/rr420/pack-checks";
import { md5Problems } from "./inputs";
import { audioJobs } from "./jobs";

const ROOT = process.cwd();
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const walk = (dir: string, re: RegExp): string[] =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p, re) : re.test(n) ? [p] : []; });

/** GZ-01 inputs: byte for byte, md5 pinned */
export const gateMd5 = () => md5Problems();

/** GZ-02: every shipped test in its official shape, every key valid */
export function gateShapes(): string[] {
  const r = allProblems();
  const out = [...r.problems];
  if (r.checked !== 60) out.push(`expected 60 Modelltests, the content has ${r.checked}`);
  if (r.items !== 1550) out.push(`expected 1,550 items, the content has ${r.items}`);
  return out;
}

/** GZ-03: no key, no WARUM and no Hören script in what the client receives before submit */
export function gateKeysServerSide(sanitize = sanitizeModelltest): string[] {
  const out: string[] = [];
  for (const r of allModelltests()) {
    const p = buildModelltest(r.level, r.module, r.test);
    const c = sanitize(p);
    const json = JSON.stringify(c);
    const where = `${r.level} T${r.test.n} ${r.module}`;
    if (/"answer"\s*:/.test(json)) out.push(`${where}: a key ("answer") is in the client payload`);
    if (/"why"\s*:/.test(json)) out.push(`${where}: a WARUM ("why") is in the client payload`);
    for (const t of p.teile) for (const i of t.items) if (i.why.length > 25 && json.includes(JSON.stringify(i.why).slice(1, -1))) out.push(`${where} ${i.id}: its WARUM text is in the client payload`);
    if (r.module === "hoeren") for (const t of p.teile) for (const x of t.texts) if (json.includes(JSON.stringify(x.body.slice(0, 60)).slice(1, -1))) out.push(`${where} Teil ${t.n}: a Hören script is in the client payload`);
  }
  // the session page must send the sanitized copy, never the raw payload
  const page = readFileSync(join(ROOT, "src", "app", "(app)", "practice", "session", "[sessionId]", "page.tsx"), "utf8");
  if (!/if \(isModelltest\(payload\)\) return sanitizeModelltest\(payload\);/.test(page)) out.push("the session page does not sanitize a Modelltest payload");
  if (/ModelltestComposer[^>]*payload=\{current\.item\.payload/.test(page)) out.push("the session page passes the raw payload to the composer");
  return out;
}

/** GZ-06: every clip (270 new + 96 live) is rendered from its own script, is the file that was checked, and passed the listen check */
export function gateAudio(): string[] {
  const out: string[] = [];
  const mf = join(ROOT, "src", "content", "rr420-audio", "manifest.json");
  if (!existsSync(mf)) return ["no audio manifest"];
  const m = JSON.parse(readFileSync(mf, "utf8")) as Record<string, { file: string; sha256: string; textSha256: string; listen: { ok: boolean } }>;
  const jobs = audioJobs();
  if (jobs.filter((j) => j.source === "new").length !== 270) out.push(`expected 270 new clips, found ${jobs.filter((j) => j.source === "new").length}`);
  if (jobs.filter((j) => j.source === "live").length !== 96) out.push(`expected 96 live clips, found ${jobs.filter((j) => j.source === "live").length}`);
  for (const j of jobs) {
    const e = m[j.clip.id];
    if (!e) { out.push(`${j.key}: no checked clip ${j.clip.id} (its script changed, or it was never rendered)`); continue; }
    if (e.textSha256 !== sha(spokenText(j.clip.lines))) out.push(`${j.key}: the clip was checked against another text`);
    const f = join(ROOT, "public", ...e.file.split("/"));
    if (!existsSync(f)) out.push(`${j.key}: clip file missing`);
    else if (sha(readFileSync(f)) !== e.sha256) out.push(`${j.key}: the clip file is not the one that was listen-checked (different bytes)`);
    if (!e.listen.ok) out.push(`LISTEN ${j.key}: listen check failed (the item stays inactive)`);
  }
  return out;
}

/** GZ-06: the learner path makes no paid TTS call */
export function gatePaidTts(): string[] {
  const out: string[] = [];
  const files = [...walk(join(ROOT, "src"), /\.(ts|tsx)$/)];
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    const rel = relative(ROOT, f).split("\\").join("/");
    if (/api\.openai\.com\/v1\/audio\/speech|\/audio\/speech["'`]/.test(s)) out.push(`${rel}: calls the paid OpenAI speech (TTS) endpoint`);
    if (/\bsynthesize(Speech|Dialogue)\b/.test(s)) out.push(`${rel}: uses the removed paid TTS helper`);
    if (/["']tts-1(-hd)?["']/.test(s) && !/src\/lib\/ai\/models\.ts$/.test(rel)) out.push(`${rel}: names the paid tts-1 model`);
  }
  const route = readFileSync(join(ROOT, "src", "app", "api", "goethe", "audio", "[attemptId]", "route.ts"), "utf8");
  if (/@\/lib\/ai\//.test(route) || /fetch\(/.test(route)) out.push("the audio route imports an AI helper or makes a network call");
  return out;
}

/** GZ-07: no page claims official status, an official score or "the real exam" (a negated mention — "not an official …" — is fine) */
const CLAIMS: RegExp[] = [
  /offiziell(?:e|es|en|er)?\s+(?:Ergebnis|Ergebnisse|Bewertung|Punktzahl|Note|Zertifikat|Prüfungsergebnis)/gi,
  /official\s+(?:Goethe(?:-Institut)?\s+)?(?:score|scores|result|results|rating|grade|certificate|exam result)/gi,
  /(?:this is|these are|take|real|actual)\s+the\s+real\s+(?:Goethe\s+)?exam/gi,
  /\breal\s+(?:Goethe\s+)?exam\s+(?:questions|papers|tasks)\b/gi,
  /\b(?:echte|originale?)\s+(?:Goethe-)?Prüfung(?:saufgaben|sfragen)?\b/gi,
  /\b(?:approved|endorsed|certified|licensed)\s+by\s+the\s+Goethe/gi,
  /\bofficial\s+(?:Goethe(?:-Institut)?\s+)?(?:partner|practice test|mock|Modelltest)\b/gi,
];
const NEGATION = /\b(not|never|no|kein|keine|nicht|nie|isn't|aren't|without|instead of|nor)\b[^.!?]{0,60}$/i;
export function honestProblems(text: string, where: string): string[] {
  const out: string[] = [];
  for (const re of CLAIMS)
    for (const m of text.matchAll(re)) {
      const before = text.slice(Math.max(0, (m.index ?? 0) - 80), m.index ?? 0);
      if (!NEGATION.test(before)) out.push(`${where}: "${m[0]}" (no negation before it)`);
    }
  return out;
}
export function gateHonest(): string[] {
  const out: string[] = [];
  // every page, component, library and content file of the app (the RR-420 content file included: every string the pages show)
  for (const f of walk(join(ROOT, "src"), /\.(ts|tsx|json|md)$/)) out.push(...honestProblems(readFileSync(f, "utf8"), relative(ROOT, f).split("\\").join("/")));
  // the trademark line is kept
  const labels = readFileSync(join(ROOT, "src", "lib", "rr420", "labels.ts"), "utf8");
  if (!labels.includes("Goethe-Zertifikat is a trademark of the Goethe-Institut. AlmiGoethe is not affiliated with the Goethe-Institut.")) out.push("the trademark line is missing");
  if (!labels.includes("AlmiGoethe model answer (estimate), not an official Goethe-Institut rating")) out.push("the model-answer label is missing");
  return out;
}

/** GZ-04: no model answer in a task view, nothing of a pack lost, the C2 lines on the C2 pages */
export function gatePacks(): string[] {
  const out = packProblems().problems;
  const unit = readFileSync(join(ROOT, "src", "app", "(app)", "practice", "pack", "[level]", "[module]", "[unit]", "page.tsx"), "utf8");
  if (!/level === "C2" && module === "schreiben" && <p[^>]*>\{C2_LITERATURE_LINE\}/.test(unit)) out.push("the C2 Schreiben page does not show the literature line");
  if (!/u\.kind === "rewrite" && <p[^>]*>\{C2_REWRITE_LINE\}/.test(unit)) out.push("the C2 Umformulieren page does not say it is self-check practice");
  return out;
}

/** the build's seed:prod never writes RR-420 rows; the random practice pickers never draw a Modelltest */
export function gateSeedPath(): string[] {
  const out: string[] = [];
  const append = readFileSync(join(ROOT, "scripts", "seed", "append.ts"), "utf8");
  if (/rr420|almigoethe_content/i.test(append)) out.push("seed:prod (append.ts) reads RR-420 content: a deploy would write it");
  const imports = [...append.matchAll(/from "(\.\/[^"]+)"/g)].map((m) => m[1]).sort();
  if (imports.join(",") !== "./_failure,./hoeren,./lesen,./schreiben,./sprechen") out.push(`append.ts imports changed: ${imports.join(",")}`);
  const session = readFileSync(join(ROOT, "src", "lib", "goethe", "session.ts"), "utf8");
  // RR-452: one picker query (the learner's sweep) instead of three random tries; every picker query must still spread notMt
  if (!/const notMt = \{ topicTag: \{ not: MT_TOPIC \} \};/.test(session) || (session.match(/\.\.\.notMt/g) ?? []).length < (session.match(/prisma\.goetheItem\.findMany\(/g) ?? []).length - (session.match(/findMany\(\{\s*where: \{ id: input\.itemId/g) ?? []).length) out.push("the practice picker does not exclude Modelltests");
  return out;
}

export const GATES: Record<string, () => string[]> = {
  "inputs md5": gateMd5,
  "shapes and keys": gateShapes,
  "keys server-side": () => gateKeysServerSide(),
  "audio clips": gateAudio,
  "no paid TTS": gatePaidTts,
  "honest pages": gateHonest,
  "packs": gatePacks,
  "seed path": gateSeedPath,
};
