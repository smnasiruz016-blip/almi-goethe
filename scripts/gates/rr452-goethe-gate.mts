// RR-452 gate (17 Dec 2026): what the 17 Dec inventory found wrong in AlmiGoethe stays fixed.
//
//   G1 AUDIO     every one of the 113 exam Hörverstehen items plays pre-rendered audio: every part is in the manifest, passed the
//                listen check, its file is in public/ with the manifest's sha256; only de-DE-KatjaNeural / de-DE-ConradNeural speak;
//                no label, heading or the TestDaF summary is spoken, and no word of the script is dropped; nothing renders at runtime
//   G2 PICKER    no Math.random() picks an item; the learner's sweep reaches every item of a pool before any repeats (return visits
//                and "Next item" alike), and differs between learners; the exam page offers "Next item", a finished set "Next set"
//   G3 CLAIMS    no "full mock", "full-length", "real/official format", "recorded (in advance / German voices)", "coming soon"
//   G4 ANSWERS   a Schreiben pack's model answers need an attempt of at least 5 words; Modelltest keys and explanations stay
//                server-side until submit
//   G5 COUNTER   one word rule everywhere (a word has a letter or digit), the composers, the pack form and both graders use it
//   G6 HEADER    signed in, the header shows Account (never "Log in"); /api/me says only whether someone is signed in
//
//   npx tsx scripts/gates/rr452-goethe-gate.mts            → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr452-goethe-gate.mts --red=all  → each injected fault must turn the gate RED by its own rule
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HV_ITEMS } from "../rr452/exam-source";
import { examParts, spokenOf, SUMMARY_SPLIT, EXAM_VOICE } from "../../src/lib/rr452/exam-audio";
import { servedExamAudio, type ExamManifestEntry } from "../../src/lib/rr452/exam-audio-served";
import { judgeClip, listenWords } from "../../src/lib/rr420/listen-check";
import { learnerOrder, nextAfter, seenThisRound, sweepKey } from "../../src/lib/rr452/sweep";
import { countWords } from "../../src/lib/rr452/words";
import { packAnswerReady } from "../../src/lib/rr452/pack-answer";
import { SIGNED_IN_NAV, SIGNED_OUT_NAV } from "../../src/components/header-nav";

const ROOT = join(import.meta.dirname, "..", "..");
const FILES = [
  "src/lib/goethe/session.ts", "src/lib/exams/pick.ts", "src/app/(app)/exams/[exam]/[section]/page.tsx",
  "src/app/(app)/practice/session/[sessionId]/page.tsx", "src/components/exams/ExamItemRunner.tsx",
  "src/components/goethe/GoetheComposer.tsx", "src/components/goethe/PackTaskForm.tsx", "src/lib/exams/graders/productive.ts",
  "src/lib/goethe/tasks/schreiben.ts", "src/app/(app)/practice/pack/actions.ts", "src/components/GlobalHeader.tsx",
  "src/components/HeaderMobileMenu.tsx", "src/components/HeaderAuthNav.tsx", "src/app/api/me/route.ts",
  "src/app/page.tsx", "src/app/pricing/page.tsx", "src/app/(app)/practice/mock/page.tsx", "src/app/(app)/practice/page.tsx",
  "src/app/(app)/account/page.tsx", "src/components/goethe-seo/kit.tsx", "src/lib/goethe/registry.ts",
  "src/app/(app)/practice/modelltests/page.tsx", "src/components/exams-seo/pages.tsx", "src/app/pruefung/page.tsx",
  "src/app/(auth)/signup/page.tsx", "src/components/goethe/GoetheSessionResult.tsx", "src/app/api/goethe/submit/route.ts",
  "src/app/(app)/practice/session/[sessionId]/page.tsx",
] as const;
type World = {
  items: any[];
  manifest: Record<string, ExamManifestEntry>;
  files: Record<string, string>;
  fileBytes: (url: string) => Buffer | null;
  countWords: (s: string) => number;
  packReady: (s: string) => boolean;
  signedIn: readonly { label: string; href: string }[];
};
const read = (f: string) => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : "");
const load = (): World => ({
  items: JSON.parse(JSON.stringify(HV_ITEMS)),
  manifest: existsSync(join(ROOT, "src/content/rr452-exam-audio/manifest.json")) ? JSON.parse(read("src/content/rr452-exam-audio/manifest.json")) : {},
  files: Object.fromEntries([...new Set(FILES)].map((f) => [f, read(f)])),
  fileBytes: (url) => (existsSync(join(ROOT, "public", url)) ? readFileSync(join(ROOT, "public", url)) : null),
  countWords,
  packReady: packAnswerReady,
  signedIn: SIGNED_IN_NAV,
});

/** the script as the learner would read it, minus what is not audio: headings, speaker labels, type tags, the summary sheet */
function scriptWords(it: any): string[] {
  const p = it.payload ?? {};
  const raw: string = p.segments?.length ? p.segments.map((s: any) => s.script).join("\n") : String(p.audioScript ?? "").split(SUMMARY_SPLIT)[0];
  const stripped = raw
    .split("\n")
    .filter((l) => !/^(?:Text|Mitteilung|Aussage|Nachricht|Ansage|Durchsage) \d+$/.test(l.trim()))
    .join("\n")
    .replace(/(^|\n|\s[—–]\s)\s*([A-ZÄÖÜ][\p{L}.\-]*(?: [A-ZÄÖÜ][\p{L}.\-]*){0,2}):\s+/gu, (m, pre: string, lab: string) => {
      if (["Achtung", "Kurze Info", "Hinweis", "Wichtig", "Bitte beachten"].includes(lab)) return m;
      return `${pre} `;
    });
  return listenWords(stripped);
}

/** source without comment lines: a comment may name what the code no longer does */
const code = (s: string) => s.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => l.replace(/\/\/.*$/, "")).join("\n");

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  const f = w.files;
  // ── G1 AUDIO
  if (w.items.length !== 113) bad.push(["G1", `${w.items.length} exam Hörverstehen items, expected 113`]);
  const voices = new Set(Object.values(EXAM_VOICE));
  for (const it of w.items) {
    const served = servedExamAudio(it, w.manifest);
    if (!served) { bad.push(["G1", `${it.exam} "${it.title}": no checked audio for every part (the learner would get text only)`]); continue; }
    const parts = examParts(it);
    for (const p of parts) {
      const e = w.manifest[p.id];
      const buf = w.fileBytes(e.file);
      if (!buf) bad.push(["G1", `${e.file} missing from public/`]);
      else if (createHash("sha256").update(buf).digest("hex") !== e.sha256) bad.push(["G1", `${e.file}: bytes differ from the manifest's sha256`]);
      for (const l of p.lines) {
        if (!voices.has(l.voice)) bad.push(["G1", `${it.exam} "${it.title}": voice ${l.voice} is not Katja or Conrad`]);
        if (/ZUSAMMENFASSUNG/.test(l.text)) bad.push(["G1", `${it.exam} "${it.title}": the written summary is spoken`]);
        if (/^(?:Text|Mitteilung|Aussage) \d+$/.test(l.text)) bad.push(["G1", `${it.exam} "${it.title}": a heading is spoken: "${l.text}"`]);
      }
    }
    // exactly the script's words, labels and headings removed: none dropped (recall 1) and none added (a spoken label is an extra word)
    const want = scriptWords(it), said = listenWords(parts.map(spokenOf).join(" "));
    const heard = judgeClip(want.join(" "), said.join(" "));
    if (heard.recall < 1) bad.push(["G1", `${it.exam} "${it.title}": the audio drops words of the script (recall ${heard.recall.toFixed(3)})`]);
    if (said.length !== want.length) bad.push(["G1", `${it.exam} "${it.title}": the audio says ${said.length} words, the script without labels has ${want.length} (a label or heading is spoken)`]);
  }
  if (/speechSynthesis|SpeechSynthesisUtterance|edge[-_]tts|tts-1"/.test(f["src/components/exams/ExamItemRunner.tsx"] + f["src/lib/exams/pick.ts"])) bad.push(["G1", "speech is generated at runtime"]);
  if (!/data-testid="exam-audio"/.test(f["src/components/exams/ExamItemRunner.tsx"])) bad.push(["G1", "the exam runner has no audio player"]);

  // ── G2 PICKER
  for (const file of ["src/lib/goethe/session.ts", "src/lib/exams/pick.ts"]) if (/Math\.random\(\)/.test(code(f[file]))) bad.push(["G2", `${file} still picks with Math.random()`]);
  if (!/nextAfter\(/.test(f["src/lib/goethe/session.ts"]) || !/nextAfter\(/.test(f["src/lib/exams/pick.ts"])) bad.push(["G2", "a picker does not use the learner's sweep"]);
  if (!/data-testid="next-item"[\s\S]{0,40}|after=\$\{item\.id\}/.test(f["src/app/(app)/exams/[exam]/[section]/page.tsx"]) || !/after: after/.test(f["src/app/(app)/exams/[exam]/[section]/page.tsx"])) bad.push(["G2", "the exam section page has no working Next item"]);
  if (!/data-testid="next-set"/.test(f["src/app/(app)/practice/session/[sessionId]/page.tsx"]) || !/startSession\(/.test(f["src/app/(app)/practice/session/[sessionId]/page.tsx"])) bad.push(["G2", "a finished practice set has no Next set"]);
  const pool = Array.from({ length: 23 }, (_, i) => `item${String(i).padStart(2, "0")}`);
  for (const mode of ["return", "next"] as const) {
    const hist: string[] = [];
    let last: string | null = null;
    for (let k = 0; k < pool.length; k++) {
      const id: string = nextAfter(learnerOrder(pool, sweepKey("u1", "exam", "DTZ", mode)), seenThisRound(pool, hist), mode === "next" ? last : null)!;
      hist.push(id);
      last = id;
    }
    if (new Set(hist).size !== pool.length) bad.push(["G2", `sweep (${mode}): ${new Set(hist).size} distinct of ${pool.length} in ${pool.length} draws`]);
  }
  if (learnerOrder(pool, sweepKey("u1", "x")).join() === learnerOrder(pool, sweepKey("u2", "x")).join()) bad.push(["G2", "two learners get the same order"]);

  // ── G3 CLAIMS
  const BANNED: [RegExp, string][] = [
    [/\bfull mock\b|>Full mock<|"Full mock"/i, "full mock"], [/full-length practice|A full-length practice run/i, "full-length"],
    [/real format|official format/i, "real/official format"], [/recorded in advance|recorded German voices/i, "recorded voices"],
    [/coming soon|kommt bald/i, "coming soon"],
  ];
  for (const [file, text] of Object.entries(f)) {
    const visible = text.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    for (const [re, name] of BANNED) if (re.test(visible)) bad.push(["G3", `${file}: "${name}"`]);
  }

  // ── G4 ANSWERS
  if (w.packReady("x") || w.packReady("eins zwei drei vier") || !w.packReady("Ich schreibe dir heute kurz.")) bad.push(["G4", "a Schreiben pack opens its model answers without a 5-word attempt"]);
  if (!/packAnswerReady\(text\("answer"\)\)/.test(f["src/app/(app)/practice/pack/actions.ts"])) bad.push(["G4", "the pack action does not require an attempt before the model answers"]);

  // ── G5 COUNTER
  if (w.countWords("— Hallo , Anna – 3 Uhr …") !== 4) bad.push(["G5", `countWords counts punctuation as words (${w.countWords("— Hallo , Anna – 3 Uhr …")}, expected 4)`]);
  for (const file of ["src/components/exams/ExamItemRunner.tsx", "src/components/goethe/GoetheComposer.tsx", "src/components/goethe/PackTaskForm.tsx", "src/lib/exams/graders/productive.ts", "src/lib/goethe/tasks/schreiben.ts"]) {
    if (!/countWords/.test(f[file]) || /split\(\/\\s\+\/\)\.length/.test(f[file])) bad.push(["G5", `${file} does not use the one word rule`]);
  }

  // ── G6 HEADER
  if (!w.signedIn.some((x) => x.label === "Account") || w.signedIn.some((x) => /log ?in/i.test(x.label))) bad.push(["G6", "signed in, the header does not show Account (or still shows Log in)"]);
  if (/"Log in"|href="\/login"/.test(f["src/components/GlobalHeader.tsx"])) bad.push(["G6", "GlobalHeader hard-codes Log in"]);
  if (!/<HeaderAuthNav \/>/.test(f["src/components/GlobalHeader.tsx"]) || !/navFor\(signedIn\)/.test(f["src/components/HeaderMobileMenu.tsx"])) bad.push(["G6", "the header does not follow the sign-in state"]);
  if (!/json\(\{ loggedIn: Boolean\(user\) \}/.test(f["src/app/api/me/route.ts"])) bad.push(["G6", "/api/me must say only loggedIn"]);
  void SIGNED_OUT_NAV;
  return bad;
}

const FAULTS: Record<string, [string, (w: World) => void]> = {
  "no-audio": ["G1", (w) => { const p = examParts(w.items[5])[0]; delete w.manifest[p.id]; }],
  "failed-listen": ["G1", (w) => { const p = examParts(w.items[40])[0]; w.manifest[p.id] = { ...w.manifest[p.id], listen: { ok: false, recall: 0.4 } }; }],
  "bad-bytes": ["G1", (w) => { const p = examParts(w.items[60])[0]; w.manifest[p.id] = { ...w.manifest[p.id], sha256: "0".repeat(64) }; }],
  "script-changed": ["G1", (w) => { const it = w.items.find((x) => x.payload?.audioScript); it.payload.audioScript += " Danke schön."; }],
  "runtime-tts": ["G1", (w) => { w.files["src/components/exams/ExamItemRunner.tsx"] += "\nwindow.speechSynthesis.speak(new SpeechSynthesisUtterance(t));"; }],
  "math-random": ["G2", (w) => { w.files["src/lib/exams/pick.ts"] += "\nconst chosen = pool[Math.floor(Math.random() * pool.length)];"; }],
  "no-next-item": ["G2", (w) => { w.files["src/app/(app)/exams/[exam]/[section]/page.tsx"] = w.files["src/app/(app)/exams/[exam]/[section]/page.tsx"].replace("after: after", "after: null").replace(/after=\$\{item\.id\}/, ""); }],
  "no-next-set": ["G2", (w) => { w.files["src/app/(app)/practice/session/[sessionId]/page.tsx"] = w.files["src/app/(app)/practice/session/[sessionId]/page.tsx"].replace('data-testid="next-set"', ""); }],
  "full-mock": ["G3", (w) => { w.files["src/app/page.tsx"] += '\nconst X = "Full mock for any level — all four modules in exam order";'; }],
  "real-format": ["G3", (w) => { w.files["src/components/exams-seo/pages.tsx"] += "\n<p>each on its own official format</p>"; }],
  "empty-pack": ["G4", (w) => { w.packReady = (s) => s.trim().length > 0; }],
  "char-counter": ["G5", (w) => { w.countWords = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0); }],
  "header-login": ["G6", (w) => { w.signedIn = [{ label: "Practice", href: "/practice" }, { label: "Log in", href: "/login" }]; }],
  "me-leaks": ["G6", (w) => { w.files["src/app/api/me/route.ts"] = w.files["src/app/api/me/route.ts"].replace("json({ loggedIn: Boolean(user) }", "json({ loggedIn: Boolean(user), email: user?.email }"); }],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let ok = 0;
  for (const n of names) {
    const [rule, inject] = FAULTS[n];
    const w = load();
    inject(w);
    const hit = check(w).filter(([r]) => r === rule);
    if (hit.length) { ok++; console.log(`RED   --red=${n.padEnd(16)} → ${rule}  ${hit[0][1].slice(0, 110)}`); } else console.log(`✗ --red=${n} did NOT turn ${rule} red`);
  }
  if (ok !== names.length) process.exit(1);
  console.log(`✓ all ${ok} injected fault(s) turned the gate RED by their own rule`);
} else {
  const w = load();
  const bad = check(w);
  console.log(`=== RR-452 AlmiGoethe gate — ${w.items.length} exam listening items · ${Object.keys(w.manifest).length} clips ===`);
  if (bad.length) { for (const [r, m] of [...bad.filter(([r]) => r !== "G1"), ...bad.filter(([r]) => r === "G1")].slice(0, 40)) console.error(`✗ ${r}  ${m}`); const per: Record<string, number> = {}; for (const [r] of bad) per[r] = (per[r] ?? 0) + 1; console.error(`RED — ${bad.length} problem(s): ${Object.entries(per).map(([r, n]) => `${r} ${n}`).join(", ")}`); process.exit(1); }
  console.log("✓ G1 audio for all 113 · G2 learner's sweep + Next item/set · G3 no false claims · G4 answers after an attempt · G5 one word rule · G6 header Account");
}
