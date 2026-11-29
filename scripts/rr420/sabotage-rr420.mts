// RR-420 · SABOTAGE (the command's §4 list): each fault is planted in the REAL file production consumes, the build's own gate
// (scripts/rr420/rr420-gate.mts, the `gate:rr420` step of `npm run build`) is run as a hidden child process and must turn RED with the
// expected message; the file is then restored from its byte backup (sha256 checked) and the gate must be GREEN again.
// Run it only when nothing else is using these files (no render, no transcription, no commit).
//   npx tsx scripts/rr420/sabotage-rr420.mts
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { judgeClip } from "../../src/lib/rr420/listen-check";
import { spokenText } from "../../src/lib/rr420/audio";
import { audioJobs } from "./jobs";

const ROOT = process.cwd();
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const P = (...p: string[]) => join(ROOT, ...p);
function gate(): { code: number; out: string } {
  const r = spawnSync(process.execPath, [P("node_modules", "tsx", "dist", "cli.mjs"), P("scripts", "rr420", "rr420-gate.mts")], { cwd: ROOT, windowsHide: true, encoding: "utf8", shell: false });
  return { code: r.status ?? 1, out: `${r.stdout}\n${r.stderr}` };
}
let ok = 0, bad = 0;
const lines: string[] = [];
function plant(name: string, file: string, change: (s: Buffer) => Buffer, expect: RegExp) {
  const before = readFileSync(file);
  const h = sha(before);
  let red = false, green = false, msg = "";
  try {
    writeFileSync(file, change(before));
    const g = gate();
    red = g.code !== 0 && expect.test(g.out);
    msg = (g.out.split("\n").find((l) => expect.test(l)) ?? g.out.split("\n").find((l) => /FAIL/.test(l)) ?? "").trim();
  } finally {
    writeFileSync(file, before);
  }
  const restored = sha(readFileSync(file)) === h;
  const g2 = gate();
  green = restored && g2.code === 0;
  const pass = red && green;
  pass ? ok++ : bad++;
  const line = `  ${pass ? "PASS" : "FAIL"}  ${name}: planted → ${red ? "RED" : "still GREEN (blind!)"}; restored (sha256 ${restored ? "same" : "DIFFERENT"}) → ${green ? "GREEN" : "still RED"} · ${msg.slice(0, 160)}`;
  console.log(line);
  lines.push(line);
}
const json = (f: (c: { levels: Record<string, { tests: { modules: Record<string, { teile: { items: { kind: string; answer: string; options?: string[] }[] }[] }> }[] }> }) => void) =>
  (b: Buffer) => { const c = JSON.parse(b.toString("utf8")); f(c); return Buffer.from(JSON.stringify(c)); };
const CONTENT_FILE = P("src", "content", "rr420", "almigoethe_content_v1.json");

const base = gate();
console.log(`baseline gate: exit ${base.code}`);
if (base.code !== 0) { console.log(base.out); process.exit(1); }

plant("a test with one item missing in one Teil (B1 Modelltest 1 Lesen Teil 3)", CONTENT_FILE, json((c) => { c.levels.B1.tests[0].modules.lesen.teile[2].items.pop(); }), /B1 T1 lesen: shape 6\/6\/6\/7\/4 differs from the official 6\/6\/7\/7\/4/);
plant("an MC item with two keys (B2 Modelltest 2 Hören Teil 2, item 1: key 'a,b')", CONTENT_FILE, json((c) => { c.levels.B2.tests[1].modules.hoeren.teile[1].items[0].answer = "a,b"; }), /B2 T2 hoeren Teil 2 t2-1: MC key "a,b" is not exactly one of the options/);
plant("a matching answer not in the Teil's letters (C1 Modelltest 3 Lesen Teil 3, item 1: 'k')", CONTENT_FILE, json((c) => { c.levels.C1.tests[2].modules.lesen.teile[2].items[0].answer = "k"; }), /C1 T3 lesen Teil 3 t3-1: matching key "k" is not in the Teil's letters/);
plant("a key leaked into the client payload (sanitizeModelltest keeps `answer`)", P("src", "lib", "rr420", "modelltest.ts"),
  (b) => Buffer.from(b.toString("utf8").replace("if (i.options) ci.options = i.options;", "if (i.options) ci.options = i.options;\n          (ci as Record<string, unknown>).answer = i.answer;")), /a key \("answer"\) is in the client payload/);
plant("an input md5 changed (one byte added to the Source of Truth copy)", P("src", "content", "rr420", "AlmiGoethe_Step1_SourceOfTruth_2026-11-28.md"), (b) => Buffer.concat([b, Buffer.from("\n")]), /AlmiGoethe_Step1_SourceOfTruth_2026-11-28\.md: md5 [0-9a-f]{32}, pinned 34c6121a25067c495343a22ec67af7bc/);
{
  const jobs = audioJobs();
  const a = jobs.find((j) => j.key === "A1-t1-hoeren-teil1-text1")!, b = jobs.find((j) => j.key === "A1-t1-hoeren-teil1-text2")!;
  plant(`a clip rendered from a different script (${a.key} replaced by the clip of ${b.key})`, a.file, () => readFileSync(b.file), /A1-t1-hoeren-teil1-text1: the clip file is not the one that was listen-checked/);
  // and the ears: the transcript of B judged against the script of A fails the listen check
  const tr = JSON.parse(readFileSync(P("scripts", "rr420", "transcripts.json"), "utf8")).clips as Record<string, string>;
  const j = judgeClip(spokenText(a.clip.lines), tr[b.clip.id]);
  const own = judgeClip(spokenText(a.clip.lines), tr[a.clip.id]);
  const pass = !j.ok && own.ok;
  pass ? ok++ : bad++;
  const line = `  ${pass ? "PASS" : "FAIL"}  listen check on a clip of a different script: the transcript of ${b.key} against the script of ${a.key} → recall ${j.recall} (${j.ok ? "passes: blind!" : "RED"}); its own clip → recall ${own.recall} (${own.ok ? "GREEN" : "RED"})`;
  console.log(line); lines.push(line);
}
plant("a paid TTS call on the learner path (the audio route calls OpenAI /v1/audio/speech)", P("src", "app", "api", "goethe", "audio", "[attemptId]", "route.ts"),
  (b) => Buffer.from(b.toString("utf8").replace("const q = new URL(req.url).searchParams;", 'void fetch("https://api.openai.com/v1/audio/speech", { method: "POST" });\n  const q = new URL(req.url).searchParams;')), /calls the paid OpenAI speech \(TTS\) endpoint/);
plant("\"offizielles Ergebnis\" on a page (the Modelltests page)", P("src", "app", "(app)", "practice", "modelltests", "page.tsx"),
  (b) => Buffer.from(b.toString("utf8").replace("<h1 className=\"mt-1 text-3xl font-semibold text-almi-ink\">Full practice tests, A1 to C2</h1>", "<h1 className=\"mt-1 text-3xl font-semibold text-almi-ink\">Full practice tests, A1 to C2</h1>\n        <p>Ihr offizielles Ergebnis nach jedem Test.</p>")), /practice\/modelltests\/page\.tsx: "offizielles Ergebnis"/);
plant("\"official Goethe score\" on a page (the result component)", P("src", "components", "goethe", "GoetheResult.tsx"),
  (b) => Buffer.from(b.toString("utf8").replace("Answer review · {r.correct}/{r.total} correct", "Your official Goethe score · {r.correct}/{r.total} correct")), /GoetheResult\.tsx: "official Goethe score"/);

const after = gate();
console.log(`after all restores: gate exit ${after.code}`);
console.log(`sabotage: ${ok} PASS, ${bad} FAIL`);
writeFileSync(P("scripts", "rr420", "sabotage-result.txt"), [...lines, `after all restores: gate exit ${after.code}`, `sabotage: ${ok} PASS, ${bad} FAIL`].join("\n") + "\n");
process.exit(bad || after.code ? 1 : 0);
void copyFileSync;
