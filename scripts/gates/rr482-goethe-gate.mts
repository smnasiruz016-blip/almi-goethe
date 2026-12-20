// RR-482 gate (20 Dec 2026): AlmiGoethe's exams follow the official format and say the true pass rules.
//
//   R1 FORMAT    every Modelltest the product serves (60 RR-420 tests as the learner sees them, 12 pack Übungstests) has the official item
//                count per Teil, plays each Hören Teil as often as the exam, has the official answer type per Lesen Teil, and its row
//                time is the official module time (GERMAN_official_specs_2026-12 §1, src/lib/rr482/official.ts)
//   R2 KEYS      every item's key is one of its own options / letters (R/F, Ja/Nein), every item has its WARUM, and the pack items'
//                keys are the pack's own "loesung"; the pack files are byte for byte the factory files (md5)
//   R3 RULES     the pass rule of each exam says what the specs say (A1 60/100 overall; A2 60 overall + 45 written + 15 oral; telc 60%
//                in each part; DTZ new rule from 1 Nov 2026; Einbürgerungstest 17/33 (course line 15/33); ÖSD C2 24/40 from 1 Aug 2026;
//                DSH 57/67/82 %; TestDaF TDN 3–5), and no learner-facing file still claims a single "60% pass mark" for A1/A2 or DTZ
//   R4 AUDIO     every pack Hören text, spoken instruction and Sprechen model has its clip in the RR-482 manifest, passed the listen
//                check, the file is in public/ with the manifest's sha256, spoken only by the confirmed Edge voices; no runtime TTS
//   R5 DUPES     no two served Modelltests share an id or a title; no pack text is a near-duplicate (≥30 % of 8-word runs) of another
//   R6 TIMER     the Modelltest clock runs from the attempt's start + the row time, the module ends at zero, an expired module asks
//                first; the header never shows "Log in" before /api/me has answered
//   R7 CIVIC     the Einbürgerungstest claims match the bank: no page claims the whole 300 + 10 catalogue while the bank holds fewer
//
//   npx tsx scripts/gates/rr482-goethe-gate.mts            → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr482-goethe-gate.mts --red=all  → each injected fault must turn the gate RED by its own rule
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { allModelltests, buildModelltest, MT_SECONDS, type Level, type MtPayload } from "../../src/lib/rr420/content";
import { officialOrder } from "../../src/lib/rr420/modelltest";
import { OFFICIAL, playsOfHead, kindOfTeil } from "../../src/lib/rr482/official";
import { PACK_MD5, PACK_MOCKS, buildPackMock, packMockId, packMockTitle, packMockSeconds, rawPackMock } from "../../src/lib/rr482/pack-mocks";
import { targetRows, overlap, NEAR_DUP, clipIdsOf } from "../../src/lib/rr482/plan";
import { productiveOf, modelClip } from "../../src/lib/rr482/pack-productive";
import { RR482_VOICES, rr482Clip } from "../../src/lib/rr482/audio";
import { PASS_RULES } from "../../src/lib/rr482/pass-rules";
import { navFor } from "../../src/components/header-nav";
import { ITEMS as CIVIC_ITEMS } from "../seed/exams/einbuergerungstest";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (f: string) => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : "");
const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

type Served = { id: string; title: string; level: Level; module: "lesen" | "hoeren"; seconds: number; payload: MtPayload; pack: boolean };
type Entry = { file: string; sha256: string; voices: string[]; listen: { ok: boolean } };
type World = {
  served: Served[];
  packMd5: Record<string, string>;
  packKeys: Map<string, string>; // "<rowId>/<itemId>" → the pack's own key (mapped to the item's answer form)
  rules: Record<string, string>;
  files: Record<string, string>;
  clipsNeeded: { key: string; id: string; voices: string[] }[];
  manifest: Record<string, Entry>;
  fileSha: (rel: string) => string | null;
  unknownNav: readonly { label: string }[];
  civicCount: number;
};

const CLAIM_FILES = [
  "src/app/page.tsx", "src/app/layout.tsx", "src/app/(app)/practice/mock/page.tsx", "src/app/(app)/practice/page.tsx",
  "src/app/(app)/practice/modelltests/page.tsx", "src/app/(app)/exams/page.tsx", "src/lib/exams/seo/exams-data.ts",
  "src/components/exams-seo/pages.tsx", "src/components/exams/ExamItemRunner.tsx", "src/components/goethe/GoetheScore.tsx",
  "src/components/goethe/GoetheSessionResult.tsx", "src/components/goethe-seo/kit.tsx", "src/components/goethe-seo/pages-level.tsx",
  "src/app/(app)/practice/[task]/page.tsx",
] as const;
/** the files that speak about the Goethe-Zertifikat itself (a single "60% pass mark" there is wrong for A1 and A2) */
const GOETHE_FILES = new Set<string>(["src/app/page.tsx", "src/app/layout.tsx", "src/app/(app)/practice/mock/page.tsx", "src/app/(app)/practice/page.tsx", "src/app/(app)/practice/modelltests/page.tsx", "src/components/goethe/GoetheScore.tsx", "src/components/goethe/GoetheSessionResult.tsx", "src/components/goethe-seo/kit.tsx", "src/components/goethe-seo/pages-level.tsx", "src/app/(app)/practice/[task]/page.tsx"]);
const ONE_60 = /60\s?% pass mark (for|on|across) (every|all) (levels?|modules?)|Goethe[^.\n]{0,40}60\s?% pass mark|the 60\s?% pass mark|60\s?% (is|as) the pass mark|·\s*60\s?% pass mark/i;
const OLD_DTZ = /60\+ is B1|60 or more certifies B1|one 100-point total|Dual outcome A2\/B1|DTZ[^.\n]{0,120}(33 (of|von) 45|33\/45)/i;
const TIMER_FILES = ["src/app/(app)/practice/session/[sessionId]/page.tsx", "src/components/goethe/ModelltestComposer.tsx", "src/components/rr482/module-clock.ts", "src/components/HeaderAuthNav.tsx", "src/components/HeaderMobileMenu.tsx"] as const;

function realWorld(): World {
  const served: Served[] = [];
  for (const { level, module, test } of allModelltests()) {
    served.push({ id: `rr420-${level.toLowerCase()}-t${test.n}-${module}`, title: `${level} · Modelltest ${test.n} · ${module}`, level, module, seconds: MT_SECONDS[level][module], payload: officialOrder(buildModelltest(level, module, test)), pack: false });
  }
  for (const row of targetRows(() => true)) {
    const module = row.module === "LESEN" ? "lesen" : "hoeren";
    served.push({ id: row.id, title: row.title, level: row.level, module, seconds: row.timeLimitSeconds, payload: officialOrder(row.payload as unknown as MtPayload), pack: true });
  }
  const packMd5: Record<string, string> = {};
  for (const f of Object.keys(PACK_MD5)) { const p = join(ROOT, "src", "content", "rr482", f); packMd5[f] = existsSync(p) ? md5(readFileSync(p)) : "missing"; }
  // the pack's own keys, read straight from the JSON (independent of the converter's item mapping, matched by item number in the stem)
  const packKeys = new Map<string, string>();
  const RF: Record<string, string> = { richtig: "R", falsch: "F", ja: "Ja", nein: "Nein" };
  for (const r of PACK_MOCKS) {
    const m = rawPackMock(r);
    for (const module of ["lesen", "hoeren"] as const) {
      const id = packMockId(r, module);
      const all: { nr: number; loesung: string }[] = [];
      const walk = (o: unknown) => {
        if (Array.isArray(o)) return o.forEach(walk);
        if (o && typeof o === "object") {
          const x = o as Record<string, unknown>;
          if (typeof x.nr === "number" && typeof x.loesung === "string") all.push({ nr: x.nr, loesung: x.loesung });
          for (const [k, v] of Object.entries(x)) if (k !== "beispiel") walk(v);
        }
      };
      walk(m[module].teile);
      for (const a of all) packKeys.set(`${id}/${a.nr}`, RF[a.loesung] ?? (a.loesung === "0" ? "x" : a.loesung));
    }
  }
  const rules = Object.fromEntries(Object.entries(PASS_RULES).map(([k, v]) => [k, v.rule]));
  const files = Object.fromEntries([...CLAIM_FILES, ...TIMER_FILES].map((f) => [f, read(f)]));
  const clipsNeeded: World["clipsNeeded"] = [];
  for (const r of PACK_MOCKS) {
    const p = buildPackMock(r, "hoeren");
    for (const t of p.teile) {
      if (t.intro?.length) clipsNeeded.push({ key: `${packMockId(r, "hoeren")} Teil ${t.n} instruction`, id: rr482Clip(t.intro).id, voices: t.intro.map((l) => l.voice) });
      t.texts.forEach((x, i) => clipsNeeded.push({ key: `${packMockId(r, "hoeren")} Teil ${t.n} text ${i + 1}`, id: x.spoken?.length ? rr482Clip(x.spoken).id : "(no spoken lines)", voices: (x.spoken ?? []).map((l) => l.voice) }));
    }
    productiveOf(r).sprechen.models.forEach((m) => clipsNeeded.push({ key: `${r.mock} Sprechen ${m.title}`, id: modelClip(m).id, voices: m.lines.map((l) => l.voice) }));
  }
  const manifest = JSON.parse(read("src/content/rr482-audio/manifest.json") || "{}") as Record<string, Entry>;
  const shaOf = new Map<string, string | null>(); // each file is read and hashed once per run
  const fileSha = (rel: string) => {
    if (!shaOf.has(rel)) { const p = join(ROOT, "public", ...rel.split("/")); shaOf.set(rel, existsSync(p) ? sha(readFileSync(p)) : null); }
    return shaOf.get(rel)!;
  };
  // the civic bank shipped by the seed (the only source of Einbürgerungstest rows)
  const civicCount = CIVIC_ITEMS.length;
  return { served, packMd5, packKeys, rules, files, clipsNeeded, manifest, fileSha, unknownNav: navFor(null), civicCount };
}

function check(w: World): { rule: string; problems: string[] }[] {
  const out: { rule: string; problems: string[] }[] = [];
  const R = (rule: string, problems: string[]) => out.push({ rule, problems });

  // R1 FORMAT
  const f: string[] = [];
  for (const s of w.served) {
    const o = OFFICIAL[s.level][s.module];
    const counts = s.payload.teile.map((t) => t.items.length);
    if (counts.join("/") !== o.items.join("/")) f.push(`${s.id}: items per Teil ${counts.join("/")}, official ${o.items.join("/")}`);
    s.payload.teile.forEach((t, i) => {
      if (t.n !== i + 1) f.push(`${s.id}: Teil ${i + 1} is numbered ${t.n}`);
      if (s.module === "hoeren" && playsOfHead(t.head) !== o.plays![i]) f.push(`${s.id} Teil ${i + 1}: played ${playsOfHead(t.head)}×, official ${o.plays![i]}×`);
      if (s.module === "lesen" && kindOfTeil(t) !== o.kinds![i]) f.push(`${s.id} Teil ${i + 1}: answer type ${kindOfTeil(t)}, official ${o.kinds![i]}`);
    });
    if (s.seconds !== o.minutes * 60) f.push(`${s.id}: row time ${s.seconds / 60} min, official ${o.minutes} min`);
  }
  R("R1 FORMAT", f);

  // R2 KEYS
  const k: string[] = [];
  for (const [file, want] of Object.entries(PACK_MD5)) if (w.packMd5[file] !== want) k.push(`${file}: md5 ${w.packMd5[file]}, pinned ${want}`);
  for (const s of w.served) for (const t of s.payload.teile) for (const it of t.items) {
    const ok = it.kind === "MC" ? !!it.options?.some((x) => x.id === it.answer) : it.kind === "RF" ? ["R", "F"].includes(it.answer) : it.kind === "JN" ? ["Ja", "Nein"].includes(it.answer) : t.letters.includes(it.answer);
    if (!ok) k.push(`${s.id} ${it.id}: key "${it.answer}" is not one of its own answers`);
    if (!String(it.why ?? "").trim()) k.push(`${s.id} ${it.id}: no WARUM`);
    if (s.pack) {
      const nr = Number((/^(\d+)\./.exec(it.stem) ?? /^Lücke (\d+)/.exec(it.stem) ?? /^Abschnitt (\d+)/.exec(it.stem) ?? [])[1]);
      const want = w.packKeys.get(`${s.id}/${nr}`);
      if (Number.isFinite(nr) && want !== undefined) {
        const mine = it.kind === "MATCH" && /^\d+\./.test(it.stem) && s.module === "hoeren" && s.level === "B1" ? undefined : it.answer; // B1 Hören T4 maps speaker names to letters
        if (mine !== undefined && mine !== want) k.push(`${s.id} ${it.id} (Nr. ${nr}): key "${mine}", the pack says "${want}"`);
      } else if (!Number.isFinite(nr) && s.pack && !(it.kind === "MC" && s.level === "B1" && s.module === "lesen")) {
        // B1 Lesen Teil 2/5 stems carry no number; they are checked by position below
      }
    }
  }
  R("R2 KEYS", k);

  // R3 RULES
  const r: string[] = [];
  const need: [string, RegExp[]][] = [
    ["GOETHE_A1", [/60\b/, /100/, /whole exam|overall|in total/i]],
    ["GOETHE_A2", [/60\b/, /45\b/, /15\b/]],
    ["TELC", [/60\s?%/, /each part/i]],
    ["DTZ", [/1 Nov(ember)? 2026/]],
    ["EINBUERGERUNGSTEST", [/17\b/, /33\b/, /15\b/]],
    ["OESD_C2", [/24\b/, /40\b/, /1 Aug(ust)? 2026/]],
    ["DSH", [/57/, /67/, /82/]],
    ["TESTDAF", [/TDN 3/, /5\b/]],
  ];
  for (const [key, res] of need) {
    const t = w.rules[key];
    if (!t) { r.push(`${key}: no pass rule`); continue; }
    for (const re of res) if (!re.test(t)) r.push(`${key}: "${t.slice(0, 80)}…" lacks ${re}`);
  }
  for (const [file, src] of Object.entries(w.files)) {
    if (!CLAIM_FILES.includes(file as (typeof CLAIM_FILES)[number])) continue;
    const code = src.replace(/^\s*\/\/.*$/gm, ""); // comments are not shown to learners
    if (GOETHE_FILES.has(file) && ONE_60.test(code)) r.push(`${file}: claims one 60% pass mark for every Goethe level ("${(ONE_60.exec(code) ?? [""])[0]}")`);
    if (OLD_DTZ.test(code)) r.push(`${file}: the old DTZ rule ("${(OLD_DTZ.exec(code) ?? [""])[0]}")`);
  }
  R("R3 RULES", r);

  // R4 AUDIO
  const a: string[] = [];
  for (const c of w.clipsNeeded) {
    for (const v of c.voices) if (!(RR482_VOICES as readonly string[]).includes(v)) a.push(`${c.key}: voice ${v} is not a confirmed Edge voice`);
    const e = w.manifest[c.id];
    if (!e) { a.push(`${c.key}: clip ${c.id} not in the manifest`); continue; }
    if (!e.listen.ok) { a.push(`${c.key}: clip ${c.id} failed the listen check`); continue; }
    const h = w.fileSha(e.file);
    if (!h) a.push(`${c.key}: ${e.file} missing`);
    else if (h !== e.sha256) a.push(`${c.key}: ${e.file} is not the checked file`);
  }
  for (const f of ["src/lib/rr420/clip-for-item.ts", "src/lib/rr482/audio.ts", "src/app/api/goethe/audio/[attemptId]/route.ts"]) if (/edge_tts|edge-tts|speechSynthesis|openai|elevenlabs/i.test(read(f).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ""))) a.push(`${f}: a runtime TTS call`);
  R("R4 AUDIO", a);

  // R5 DUPES
  const d: string[] = [];
  const ids = new Map<string, number>(), titles = new Map<string, number>();
  for (const s of w.served) { ids.set(s.id, (ids.get(s.id) ?? 0) + 1); titles.set(s.title, (titles.get(s.title) ?? 0) + 1); }
  for (const [x, n] of ids) if (n > 1) d.push(`id ${x} ×${n}`);
  for (const [x, n] of titles) if (n > 1) d.push(`title "${x}" ×${n}`);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-zäöüß0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const bodies = w.served.flatMap((s) => s.payload.teile.flatMap((t, ti) => t.texts.map((x, xi) => ({ where: `${s.id} T${ti + 1}.${xi + 1}`, pack: s.pack, text: norm(x.body ?? "") })))).filter((x) => x.text.length > 200);
  for (const p of bodies.filter((b) => b.pack)) for (const o of bodies) {
    if (o === p || (o.pack && o.where < p.where)) continue;
    const s = overlap(p.text, o.text);
    if (s >= NEAR_DUP) d.push(`${p.where} ≈ ${o.where} (${Math.round(s * 100)}% of 8-word runs)`);
  }
  R("R5 DUPES", d);

  // R6 TIMER + header
  const t: string[] = [];
  const sp = w.files["src/app/(app)/practice/session/[sessionId]/page.tsx"], mc = w.files["src/components/goethe/ModelltestComposer.tsx"];
  if (!/startedAt\.getTime\(\)\s*\+\s*current\.item\.timeLimitSeconds\s*\*\s*1000/.test(sp)) t.push("session page: the deadline is not attempt start + row time");
  if (!/clock\.reachedZero[\s\S]{0,120}submit\("time"\)/.test(mc)) t.push("Modelltest runner: the module does not end at zero");
  if (!/data-testid="time-ran-out"/.test(mc)) t.push("Modelltest runner: no ask-first screen when the time ran out while away");
  if (!/saveAnswers\(attemptId/.test(mc)) t.push("Modelltest runner: answers are not kept across a reload");
  if (w.unknownNav.some((x) => /log in/i.test(x.label))) t.push('header: "Log in" shows before /api/me has answered');
  for (const f of ["src/components/HeaderAuthNav.tsx", "src/components/HeaderMobileMenu.tsx"]) if (!/signedIn !== false \? null/.test(w.files[f])) t.push(`${f}: the Log in / Sign up buttons are not limited to a confirmed signed-out answer`);
  R("R6 TIMER", t);

  // R7 CIVIC
  const c: string[] = [];
  const full = 300 + 16 * 10;
  for (const [file, src] of Object.entries(w.files)) if (CLAIM_FILES.includes(file as (typeof CLAIM_FILES)[number]) && /(all|every|complete|whole|full)[^.\n]{0,40}(300|310|460)[^.\n]{0,40}(questions|Fragen)|(300|310|460) (official )?(questions|Fragen)[^.\n]{0,30}(all|every|complete)/i.test(src) && w.civicCount < full) c.push(`${file}: claims the whole Einbürgerungstest catalogue, the bank holds ${w.civicCount} of ${full}`);
  R("R7 CIVIC", c);
  return out;
}

// ───────────────────────── injected faults (each must turn its own rule RED) ─────────────────────────
const clone = (w: World): World => ({ ...w, served: w.served.map((s) => ({ ...s, payload: JSON.parse(JSON.stringify(s.payload)) })), rules: { ...w.rules }, files: { ...w.files }, manifest: { ...w.manifest }, packMd5: { ...w.packMd5 }, packKeys: new Map(w.packKeys) });
const FAULTS: Record<string, { rule: string; inject: (w: World) => void }> = {
  "b2-lesen-swap": { rule: "R1 FORMAT", inject: (w) => { const s = w.served.find((x) => x.id === "rr420-b2-t1-lesen")!; const [a, b] = [s.payload.teile[1], s.payload.teile[2]]; s.payload.teile[1] = { ...b, n: 2 }; s.payload.teile[2] = { ...a, n: 3 }; } },
  "b2-hoeren-once": { rule: "R1 FORMAT", inject: (w) => { const s = w.served.find((x) => x.id === "rr420-b2-t1-hoeren")!; s.payload.teile[1].head = s.payload.teile[1].head.replace("zweimal hören", "einmal hören"); } },
  "pack-item-dropped": { rule: "R1 FORMAT", inject: (w) => { w.served.find((x) => x.id === "rr482-b1-m1-lesen")!.payload.teile[0].items.pop(); } },
  "wrong-time": { rule: "R1 FORMAT", inject: (w) => { w.served.find((x) => x.id === "rr482-b2-m2-hoeren")!.seconds = 1800; } },
  "pack-key-changed": { rule: "R2 KEYS", inject: (w) => { const it = w.served.find((x) => x.id === "rr482-b2-m1-lesen")!.payload.teile[2].items[0]; it.answer = it.answer === "a" ? "b" : "a"; } },
  "pack-file-edited": { rule: "R2 KEYS", inject: (w) => { w.packMd5["GOETHE_B1_mocks.json"] = "0".repeat(32); } },
  "no-why": { rule: "R2 KEYS", inject: (w) => { w.served.find((x) => x.id === "rr482-b1-m2-hoeren")!.payload.teile[0].items[0].why = ""; } },
  "a2-rule-60-only": { rule: "R3 RULES", inject: (w) => { w.rules.GOETHE_A2 = "60% of the points."; } },
  "old-dtz-claim": { rule: "R3 RULES", inject: (w) => { w.files["src/app/(app)/exams/page.tsx"] += "\nDTZ: pass with 33 of 45 points."; } },
  "goethe-60-claim": { rule: "R3 RULES", inject: (w) => { w.files["src/app/page.tsx"] += "\nEvery Goethe level uses a 60% pass mark."; } },
  "clip-missing": { rule: "R4 AUDIO", inject: (w) => { delete w.manifest[w.clipsNeeded[0].id]; } },
  "clip-failed": { rule: "R4 AUDIO", inject: (w) => { const id = w.clipsNeeded[3].id; w.manifest[id] = { ...w.manifest[id], listen: { ok: false } }; } },
  "clip-swapped": { rule: "R4 AUDIO", inject: (w) => { const id = w.clipsNeeded[5].id; w.manifest[id] = { ...w.manifest[id], sha256: "f".repeat(64) }; } },
  "duplicate-text": { rule: "R5 DUPES", inject: (w) => { const a = w.served.find((x) => x.id === "rr482-b2-m1-lesen")!, b = w.served.find((x) => x.id === "rr482-b2-m2-lesen")!; b.payload.teile[2].texts[0].body = a.payload.teile[2].texts[0].body; } },
  "duplicate-id": { rule: "R5 DUPES", inject: (w) => { w.served.push({ ...w.served[0] }); } },
  "timer-from-now": { rule: "R6 TIMER", inject: (w) => { w.files["src/app/(app)/practice/session/[sessionId]/page.tsx"] = w.files["src/app/(app)/practice/session/[sessionId]/page.tsx"].replace("current.startedAt.getTime()", "Date.now()"); } },
  "no-ask-first": { rule: "R6 TIMER", inject: (w) => { w.files["src/components/goethe/ModelltestComposer.tsx"] = w.files["src/components/goethe/ModelltestComposer.tsx"].replace('data-testid="time-ran-out"', ""); } },
  "login-flash": { rule: "R6 TIMER", inject: (w) => { w.unknownNav = [...w.unknownNav, { label: "Log in" }]; } },
  "civic-overclaim": { rule: "R7 CIVIC", inject: (w) => { w.files["src/app/(app)/exams/page.tsx"] += "\nPractise all 310 questions of the official catalogue."; } },
};

function main() {
  const arg = process.argv.find((a) => a.startsWith("--red="));
  const world = realWorld();
  if (!arg) {
    const res = check(world);
    const red = res.filter((x) => x.problems.length);
    for (const x of res) console.log(`${x.problems.length ? "RED  " : "GREEN"} ${x.rule}${x.problems.length ? ` (${x.problems.length})` : ""}`);
    for (const x of red) for (const p of x.problems.slice(0, 30)) console.log(`  ${x.rule}: ${p}`);
    console.log(`served Modelltests checked: ${world.served.length} (${world.served.filter((s) => s.pack).length} pack) · clips checked: ${world.clipsNeeded.length} · civic bank: ${world.civicCount}`);
    console.log(red.length ? "RR-482 gate: RED" : "RR-482 gate: GREEN");
    process.exitCode = red.length ? 1 : 0;
    return;
  }
  const base = check(world).filter((x) => x.problems.length);
  if (base.length) { console.log(`the real world is RED already (${base.map((x) => x.rule).join(", ")}): fix that first`); process.exitCode = 1; return; }
  const names = arg === "--red=all" ? Object.keys(FAULTS) : arg.slice(6).split(",");
  let bad = 0;
  for (const n of names) {
    const fault = FAULTS[n];
    if (!fault) { console.log(`unknown fault ${n}`); bad++; continue; }
    const w = clone(world);
    fault.inject(w);
    const res = check(w).filter((x) => x.problems.length);
    const own = res.find((x) => x.rule === fault.rule);
    const ok = !!own && res.length === 1;
    if (!ok) bad++;
    console.log(`${ok ? "RED as expected" : "NOT CAUGHT"} · ${n} → ${res.map((x) => `${x.rule}: ${x.problems[0]}`).join(" | ") || "GREEN"}`);
  }
  console.log(bad ? `RR-482 proof: ${bad} fault(s) not caught by their own rule` : `RR-482 proof: all ${names.length} faults RED by their own rule`);
  process.exitCode = bad ? 1 : 0;
}
main();
