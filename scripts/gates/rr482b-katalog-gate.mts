// RR-482 round 2 · the BAMF catalogue gate (Einbürgerungstest). Checks the production-consumed source: the catalogue content, the rows the
// apply script writes (katalogRowsFrom), the official key file read from BAMF's Online-Testcenter, the drawings, the test format, and the
// deploy seeder's hands-off rule.
//   tsx scripts/gates/rr482b-katalog-gate.mts            GREEN or RED (exit 1)
//   tsx scripts/gates/rr482b-katalog-gate.mts --red=all  inject every fault below; each must turn the gate RED by its OWN rule
//
//   K1 count      300 general (Aufgabe 1–300) + 16 Länder × 10 (Aufgabe 1–10) = 460 rows
//   K2 keys       every key present (0–3) and equal to the key file (the answer BAMF marks, matched to the option text)
//   K3 states     every Land row is that Land's (code, title, payload.bundesland, and its own Land named in the question or the right answer)
//   K4 source     catalogue date (Stand) and bamf.de URL, PDF md5, key source on oet.bamf.de recorded
//   K5 pictures   a picture question is served only with an original drawing (4 pictures for picture answers), else written inactive;
//                 the drawn coats/emblems/flags put the official key on the right picture
//   K6 format     33 = 30 + 3 questions, 60 minutes, pass 17, course line 15 (specs §5)
//   K7 seeder     scripts/seed/exam-append.ts leaves the catalogue sections alone (no insert, no deactivation, verify excludes them)
//   K8 unique     no duplicate title; no two questions with the same text and answers in one pool
//   K9 no key     the learner's copy of a row carries no key
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BUNDESLAENDER, BUNDESLAND_CODES, type BundeslandCode } from "../../src/lib/exams/civic-factbase";
import { KATALOG, KATALOG_PDF_MD5, katalogRowsFrom, PASS_COURSE, PASS_NATURALISATION, TEST_GENERAL, TEST_LAND, TEST_MINUTES, TEST_QUESTIONS, type Katalog, type KatalogRow } from "../../src/lib/rr482b/katalog";
import { COAT_OPTIONS, MAP_OPTIONS, PICTURE_DRAWN, pictureIdOf } from "../../src/lib/rr482b/picture-ids";
import { pictureFor } from "../../src/lib/rr482b/pictures";
import { toClient } from "../../src/lib/rr482b/client-q";

const ROOT = process.cwd();
type KeyFile = { source: string; general: Record<string, { answers: string[]; correct: number }>; states: Record<string, Record<string, { answers: string[]; correct: number }>> };
const KEYS = JSON.parse(readFileSync(join(ROOT, "src/content/rr482b/einbuergerung-keys-bamf-online.json"), "utf8")) as KeyFile;
const SEEDER = readFileSync(join(ROOT, "scripts/seed/exam-append.ts"), "utf8");

type World = { cat: Katalog; keys: KeyFile; seeder: string; format: { general: number; land: number; total: number; minutes: number; pass: number; course: number }; drawn: ReadonlySet<string>; draw: typeof pictureFor; client: typeof toClient };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const world = (): World => ({ cat: clone(KATALOG), keys: clone(KEYS), seeder: SEEDER, format: { general: TEST_GENERAL, land: TEST_LAND, total: TEST_QUESTIONS, minutes: TEST_MINUTES, pass: PASS_NATURALISATION, course: PASS_COURSE }, drawn: PICTURE_DRAWN, draw: pictureFor, client: toClient });

// text similarity, as in the key check (word-set Jaccard or character-trigram Dice, whichever is higher)
const words = (s: string) => new Set(s.toLowerCase().replace(/[„“"'’`()\[\].,;:!?…–\/-]/g, " ").split(/\s+/).filter(Boolean));
const tri = (s: string) => { const t = ` ${s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9äöüß]+/g, " ").trim()} `; const m = new Map<string, number>(); for (let i = 0; i < t.length - 2; i++) m.set(t.slice(i, i + 3), (m.get(t.slice(i, i + 3)) ?? 0) + 1); return m; };
const sim = (a: string, b: string) => {
  const A = words(a), B = words(b); let n = 0; for (const x of A) if (B.has(x)) n++; const j = A.size + B.size - n ? n / (A.size + B.size - n) : 1;
  const TA = tri(a), TB = tri(b); let m = 0, na = 0, nb = 0; for (const v of TA.values()) na += v; for (const v of TB.values()) nb += v; for (const [g, v] of TA) m += Math.min(v, TB.get(g) ?? 0);
  return Math.max(j, na + nb ? (2 * m) / (na + nb) : 1);
};
/** the key the key file gives for a question: the PDF option best matching the answer BAMF marks (picture questions: by number) */
function officialKey(q: { options: string[] }, e: { answers: string[]; correct: number } | undefined): number | null {
  if (!e || e.correct < 0 || e.correct > 3 || e.answers.length !== 4) return null;
  if (q.options.every((o, i) => o.replace(/^Bild /, "") === String(i + 1))) return e.answers[e.correct] === String(e.correct + 1) ? e.correct : null;
  const s = q.options.map((o) => sim(e.answers[e.correct], o));
  const best = s.indexOf(Math.max(...s));
  return s[best] >= 0.5 && s.filter((x) => x === s[best]).length === 1 ? best : null;
}

function check(w: World): string[] {
  const f: string[] = [];
  const { cat } = w;
  // K1
  if (cat.general.length !== 300 || cat.general.some((q, i) => q.nr !== i + 1)) f.push(`K1 general questions: ${cat.general.length}, numbered 1–300 in order: ${cat.general.every((q, i) => q.nr === i + 1)}`);
  for (const c of BUNDESLAND_CODES) { const s = cat.states[c] ?? []; if (s.length !== 10 || s.some((q, i) => q.nr !== i + 1)) f.push(`K1 ${c}: ${s.length} Land questions (need Aufgabe 1–10)`); }
  if (Object.keys(cat.states).some((k) => !(BUNDESLAND_CODES as readonly string[]).includes(k))) f.push(`K1 unknown Land in the content: ${Object.keys(cat.states).filter((k) => !(BUNDESLAND_CODES as readonly string[]).includes(k)).join(", ")}`);
  let rows: KatalogRow[] = [];
  try { rows = katalogRowsFrom(cat); } catch (e) { f.push(`K2 a row cannot be built: ${(e as Error).message}`); }
  if (rows.length && rows.length !== 460) f.push(`K1 rows: ${rows.length}, need 300 + 16 × 10 = 460`);
  // K2
  const all: { q: Katalog["general"][number]; land?: BundeslandCode }[] = [...cat.general.map((q) => ({ q })), ...BUNDESLAND_CODES.flatMap((c) => (cat.states[c] ?? []).map((q) => ({ q, land: c })))];
  for (const { q, land } of all) {
    const where = land ? `${land} ${q.nr}` : `general ${q.nr}`;
    if (q.options.length !== 4 || q.options.some((o) => !o.trim())) f.push(`K2 ${where}: ${q.options.length} answers`);
    if (q.key === null || !Number.isInteger(q.key) || q.key < 0 || q.key > 3) { f.push(`K2 ${where}: no key`); continue; }
    const e = land ? w.keys.states[land]?.[String(q.nr)] : w.keys.general[String(q.nr)];
    const k = officialKey(q, e);
    if (k === null) f.push(`K2 ${where}: the key file gives no clear key`);
    else if (k !== q.key) f.push(`K2 ${where}: key ${"abcd"[q.key]}, the key file (BAMF online) says ${"abcd"[k]}`);
  }
  for (const r of rows) {
    const q = r.payload.questions[0];
    if (r.payload.answer !== q.options.find((o) => o.id === q.answer)?.text) f.push(`K2 ${r.title}: payload.answer is not the keyed option`);
  }
  // K3
  for (const r of rows.filter((x) => x.section === "KATALOG_LAND")) {
    const code = r.title.match(/^Katalog ([A-Z]{2}) \d{2}$/)?.[1];
    if (!code || r.payload.bundesland !== code) { f.push(`K3 ${r.title}: payload.bundesland ${r.payload.bundesland}`); continue; }
    const name = BUNDESLAENDER[code as BundeslandCode].name;
    const q = r.payload.questions[0];
    if (!q.stem.includes(name) && !r.payload.answer.includes(name)) f.push(`K3 ${r.title}: neither the question nor the right answer names ${name} (a mixed-up Land?)`);
  }
  for (const r of rows.filter((x) => x.section === "KATALOG")) if (r.payload.bundesland) f.push(`K3 ${r.title}: a general question carries a Land`);
  // K4
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(cat.stand)) f.push(`K4 no catalogue date (Stand): "${cat.stand}"`);
  if (!/^https:\/\/www\.bamf\.de\/.*gesamtfragenkatalog/i.test(cat.url)) f.push(`K4 the catalogue URL is not the bamf.de file: ${cat.url}`);
  if (cat.pdfMd5 !== KATALOG_PDF_MD5) f.push(`K4 PDF md5 ${cat.pdfMd5}, pinned ${KATALOG_PDF_MD5}`);
  if (!/^https:\/\/oet\.bamf\.de\//.test(cat.keySource?.url ?? "") || !cat.keySource?.method) f.push("K4 the key source (BAMF Online-Testcenter) or its method is not recorded");
  if (!/^https:\/\/oet\.bamf\.de\//.test(w.keys.source ?? "")) f.push("K4 the key file does not name BAMF's Online-Testcenter");
  // K5
  for (const r of rows) {
    const { q } = all.find((x) => (x.land ? `Katalog ${x.land} ${String(x.q.nr).padStart(2, "0")}` : `Katalog ${String(x.q.nr).padStart(3, "0")}`) === r.title)!;
    const pid = pictureIdOf(q, (r.payload.bundesland as BundeslandCode | undefined));
    if (q.pictureOptions && !pid) f.push(`K5 ${r.title}: picture answers but no picture id`);
    if (/\bBild(es)?\b/.test(q.stem) && !pid) f.push(`K5 ${r.title}: the question shows a picture but has no picture id`);
    if (!pid) continue;
    const served = w.drawn.has(pid);
    const drawn = w.draw(pid);
    if (served && !drawn) f.push(`K5 ${r.title}: "${pid}" is listed as drawn and served, but there is no drawing`);
    if (r.active !== served) f.push(`K5 ${r.title}: the row is ${r.active ? "active" : "inactive"} but "${pid}" is ${served ? "" : "not "}listed as drawn`);
    if (r.active && !drawn) f.push(`K5 ${r.title}: served (active) without a drawing for "${pid}"`);
    if (drawn && (q.pictureOptions || /Bild \d/.test(q.options[0] ?? "")) && (drawn.kind !== "options" || drawn.options.length !== 4)) f.push(`K5 ${r.title}: picture answers need 4 drawings`);
    if (drawn) for (const s of drawn.kind === "options" ? drawn.options : [drawn.svg]) if (!/^<svg [^>]*viewBox="[^"]+"[^>]*>[\s\S]*<\/svg>$/.test(s) || /<image|href="http|data:image/.test(s)) f.push(`K5 ${r.title}: a drawing is not a self-contained SVG`);
    if (!drawn && r.active) f.push(`K5 ${r.title}: must be inactive`);
  }
  for (const c of BUNDESLAND_CODES) { const k = cat.states[c]?.[0]?.key; if (k !== undefined && k !== null && COAT_OPTIONS[c][k] !== c) f.push(`K5 ${c} Aufgabe 1: the key is picture ${k + 1}, which is drawn as the coat of ${COAT_OPTIONS[c][k]}`); }
  // RR-482 round 3: the map questions (Land Aufgabe 8) put the key on the asked Land (the geometry itself: scripts/rr482c/map-keycheck.test.mts)
  for (const c of BUNDESLAND_CODES) { const k = cat.states[c]?.[7]?.key; if (k !== undefined && k !== null && MAP_OPTIONS[c][k] !== c) f.push(`K5 ${c} Aufgabe 8: the key is number ${k + 1}, which the map puts on ${MAP_OPTIONS[c][k]}`); }
  const gk = (n: number) => cat.general[n - 1]?.key;
  if (gk(21) !== 0) f.push("K5 Aufgabe 21: the key is not picture 1 (the Bundesadler drawing)");
  if (gk(209) !== 3) f.push("K5 Aufgabe 209: the key is not picture 4 (the DDR emblem drawing)");
  if (gk(226) !== 1) f.push("K5 Aufgabe 226: the key is not picture 2 (the EU flag drawing)");
  if (gk(130) !== 0) f.push("K5 Aufgabe 130: the key is not ballot 1 (one Erststimme + one Zweitstimme)");
  // K6
  const fm = w.format;
  if (fm.general !== 30 || fm.land !== 3 || fm.total !== 33 || fm.minutes !== 60 || fm.pass !== 17 || fm.course !== 15) f.push(`K6 test format ${fm.general}+${fm.land}=${fm.total} in ${fm.minutes} min, pass ${fm.pass}, course ${fm.course}; specs: 30+3=33 in 60 min, pass 17, course 15`);
  // K7
  if (!/\(await prisma\.examItem\.findMany\(\)\)\.filter\(\(e\) => !ownedElsewhere\(e\)\)/.test(w.seeder)) f.push("K7 the deploy seeder does not leave the catalogue rows out of its reconcile (they would be deactivated or block every deploy)");
  if (!/NOT: \{ exam: "EINBUERGERUNGSTEST", section: \{ in: \[\.\.\.KATALOG_SECTIONS\] \} \}/.test(w.seeder)) f.push("K7 the deploy seeder's verify counts the catalogue rows");
  // K8
  const titles = rows.map((r) => `${r.section}::${r.title}`);
  const dupT = titles.filter((t, i) => titles.indexOf(t) !== i);
  if (dupT.length) f.push(`K8 duplicate titles: ${[...new Set(dupT)].join(", ")}`);
  const sig = (q: { stem: string; options: string[] }) => `${q.stem}||${q.options.join("|")}`;
  const gs = cat.general.map(sig); const dupQ = gs.filter((s, i) => gs.indexOf(s) !== i);
  if (dupQ.length) f.push(`K8 the same general question twice: ${dupQ.length}`);
  // K9
  for (const r of rows.slice(0, 460)) {
    const c = JSON.stringify(w.client({ title: r.title, section: r.section, payload: r.payload as never }));
    if (/"answer"|"key"/.test(c)) { f.push(`K9 ${r.title}: the learner's copy carries the key`); break; }
  }
  return f;
}

// ── the injected faults (each must turn the gate RED by its own rule) ──
const FAULTS: Record<string, { rule: string; apply: (w: World) => void }> = {
  "drop a general question": { rule: "K1", apply: (w) => { w.cat.general.pop(); } },
  "a Land with 9 questions": { rule: "K1", apply: (w) => { w.cat.states.BE.pop(); } },
  "a missing key": { rule: "K2", apply: (w) => { w.cat.general[4].key = null; } },
  "a wrong key": { rule: "K2", apply: (w) => { const q = w.cat.general[0]; q.key = ((q.key ?? 0) + 1) % 4; } },
  "a wrong key in a Land": { rule: "K2", apply: (w) => { const q = w.cat.states.TH[2]; q.key = ((q.key ?? 0) + 1) % 4; } },
  "a key file entry changed": { rule: "K2", apply: (w) => { const e = w.keys.general["100"]; e.correct = (e.correct + 1) % 4; } },
  "two Länder swapped": { rule: "K3", apply: (w) => { const a = w.cat.states.BE; w.cat.states.BE = w.cat.states.HH; w.cat.states.HH = a; } },
  "no catalogue date": { rule: "K4", apply: (w) => { w.cat.stand = ""; } },
  "a non-BAMF URL": { rule: "K4", apply: (w) => { w.cat.url = "https://example.org/fragen.pdf"; } },
  "a picture served undrawn": { rule: "K5", apply: (w) => { const d = w.draw; w.draw = (id) => (id === "karte-BE" ? null : d(id)); } }, // round 3: every id is drawn now, so the drawing goes missing instead
  "a coat order swapped": { rule: "K5", apply: (w) => { const q = w.cat.states.BY[0]; q.key = ((q.key ?? 0) + 1) % 4; w.keys.states.BY["1"].correct = q.key; } },
  "a map number on the wrong Land": { rule: "K5", apply: (w) => { const q = w.cat.states.SH[7]; q.key = ((q.key ?? 0) + 1) % 4; w.keys.states.SH["8"].correct = q.key; } },
  "a drawing that loads an outside image": { rule: "K5", apply: (w) => { const d = w.draw; w.draw = (id) => { const p = d(id); return p && p.kind === "stem" ? { kind: "stem", svg: p.svg.replace("</svg>", '<image href="https://x.test/a.png"/></svg>') } : p; }; } },
  "a 40-minute test": { rule: "K6", apply: (w) => { w.format.minutes = 40; } },
  "pass mark 16": { rule: "K6", apply: (w) => { w.format.pass = 16; } },
  "the seeder owns the catalogue again": { rule: "K7", apply: (w) => { w.seeder = w.seeder.replace("(await prisma.examItem.findMany()).filter((e) => !ownedElsewhere(e))", "await prisma.examItem.findMany()"); } },
  "a duplicated question": { rule: "K8", apply: (w) => { w.cat.general[299] = { ...clone(w.cat.general[298]), nr: 300 }; w.keys.general["300"] = clone(w.keys.general["299"]); } },
  "the key leaks to the learner": { rule: "K9", apply: (w) => { const c = w.client; w.client = (r) => ({ ...c(r), answer: r.payload.answer } as never); } },
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let bad = 0;
  for (const n of names) {
    const fault = FAULTS[n];
    if (!fault) { console.log(`unknown fault "${n}"`); bad++; continue; }
    const w = world();
    fault.apply(w);
    const fails = check(w);
    const own = fails.filter((x) => x.startsWith(fault.rule));
    if (own.length) console.log(`  RED as expected · ${n} → ${own[0]}`);
    else { console.log(`  NOT RED by ${fault.rule} · ${n} → ${fails[0] ?? "GREEN"}`); bad++; }
  }
  const base = check(world());
  if (base.length) { console.log(`the untouched source is RED: ${base[0]}`); bad++; }
  console.log(bad ? `RR-482b proof: ${bad} fault(s) NOT caught` : `RR-482b proof: all ${names.length} faults RED by their own rule`);
  process.exit(bad ? 1 : 0);
}
const fails = check(world());
if (fails.length) { console.log(`RR-482b catalogue gate: RED (${fails.length})`); for (const x of fails.slice(0, 40)) console.log(`  ${x}`); process.exit(1); }
const rows = katalogRowsFrom(KATALOG);
console.log(`RR-482b catalogue gate: GREEN · ${rows.length} rows (300 + 16 × 10), ${rows.filter((r) => r.active).length} served, ${rows.filter((r) => !r.active).length} held (picture not drawn) · keys = BAMF online key file · Stand ${KATALOG.stand}`);
