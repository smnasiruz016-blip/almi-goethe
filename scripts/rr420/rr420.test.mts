// RR-420 · unit tests (no database, no network): `npm run gate:rr420:proof`.
//   shapes · every answer kind · scoring (known-right, known-wrong, boundary, malformed) · keys server-side · review · packs ·
//   listen-check judge · voices · the owner write's plan (fresh, equal, drifted, twin, failed clip) · every RR-420 gate PASSES.
import assert from "node:assert/strict";
import { allModelltests, buildModelltest, CONTENT, SHAPES, type Level, type ModuleKey } from "../../src/lib/rr420/content";
import { problemsOf } from "../../src/lib/rr420/validate";
import { reviewModelltest, sanitizeModelltest, scoreModelltest, playsFor } from "../../src/lib/rr420/modelltest";
import { fractionToModuleScore } from "../../src/lib/goethe/goethe-scale";
import { MODULE_HANDLERS } from "../../src/lib/goethe/registry";
import { packUnits, formMatches } from "../../src/lib/rr420/packs";
import { judgeClip, deNumber, listenWords } from "../../src/lib/rr420/listen-check";
import { clipForLive, clipForText, VOICES } from "../../src/lib/rr420/audio";
import { decide, targetRows, type LiveRow } from "../../src/lib/rr420/plan";
import { GATES } from "./gates";

let pass = 0, fail = 0;
const t = (name: string, f: () => void | Promise<void>) => Promise.resolve().then(f).then(() => { pass++; console.log(`  PASS  ${name}`); }, (e) => { fail++; console.log(`  FAIL  ${name}\n        ${String((e as Error).message).split("\n").slice(0, 6).join("\n        ")}`); });
const mt = (level: Level, module: ModuleKey, n = 1) => buildModelltest(level, module, CONTENT.levels[level].tests[n - 1]);
const key = (p: ReturnType<typeof mt>) => Object.fromEntries(p.teile.flatMap((x) => x.items.map((i) => [i.id, i.answer])));
const wrong = (p: ReturnType<typeof mt>) => Object.fromEntries(p.teile.flatMap((x) => x.items.map((i) => [i.id, i.kind === "RF" ? (i.answer === "R" ? "F" : "R") : i.kind === "JN" ? (i.answer === "Ja" ? "Nein" : "Ja") : i.kind === "MC" ? i.options!.find((o) => o.id !== i.answer)!.id : x.letters.find((l) => l !== i.answer)!])));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

await t("every one of the 60 shipped tests has its official shape (items per Teil)", () => {
  const seen = new Set<string>();
  for (const r of allModelltests()) {
    const p = buildModelltest(r.level, r.module, r.test);
    assert.deepEqual(p.teile.map((x) => x.items.length), SHAPES[r.level][r.module], `${r.level} T${r.test.n} ${r.module}`);
    assert.deepEqual(problemsOf(p), []);
    seen.add(`${r.level}-${r.module}-${r.test.n}`);
  }
  assert.equal(seen.size, 60);
});
await t("shape: one item missing in one Teil fails", () => { const p = clone(mt("B1", "lesen")); p.teile[2].items.pop(); assert.match(problemsOf(p).join(), /shape 6\/6\/6\/7\/4 differs from the official 6\/6\/7\/7\/4/); });
await t("shape: Teile out of order fail", () => { const p = clone(mt("A2", "hoeren")); [p.teile[0], p.teile[1]] = [p.teile[1], p.teile[0]]; assert.ok(problemsOf(p).some((x) => /out of order/.test(x))); });
await t("kind MC2 (A1 Lesen Teil 2, a/b)", () => { const i = mt("A1", "lesen").teile[1].items[0]; assert.equal(i.kind, "MC"); assert.equal(i.options!.length, 2); assert.ok(["a", "b"].includes(i.answer)); });
await t("kind MC3 (B1 Lesen Teil 2) and MC4 (C1 Lesen Teil 1, C2 Lesen Teil 1)", () => {
  assert.equal(mt("B1", "lesen").teile[1].items[0].options!.length, 3);
  assert.equal(mt("C1", "lesen").teile[0].items[0].options!.length, 4);
  assert.equal(mt("C2", "lesen").teile[0].items[0].options!.length, 4);
});
await t("kind R/F (A1 Lesen Teil 1) and Ja/Nein (A2 Hören Teil 4, B1 Lesen Teil 4, C2 Hören Teil 1)", () => {
  assert.ok(mt("A1", "lesen").teile[0].items.every((i) => i.kind === "RF" && /^[RF]$/.test(i.answer)));
  for (const [l, m, n] of [["A2", "hoeren", 3], ["B1", "lesen", 3], ["C2", "hoeren", 0]] as const) assert.ok(mt(l, m).teile[n].items.every((i) => i.kind === "JN" && /^(Ja|Nein)$/.test(i.answer)), `${l} ${m}`);
});
await t("kind matching with x (B1 Lesen Teil 3: ads a–j plus x, one situation has no ad)", () => {
  for (let n = 1; n <= 5; n++) { const T = mt("B1", "lesen", n).teile[2]; assert.deepEqual(T.letters, [..."abcdefghij", "x"]); assert.equal(T.items.filter((i) => i.answer === "x").length, 1, `T${n}`); }
});
await t("kind W (A2 Hören Teil 2: a–i from the instruction; B1 Hören Teil 4: speakers a–c)", () => {
  assert.deepEqual(mt("A2", "hoeren").teile[1].letters, [..."abcdefghi"]);
  assert.deepEqual(mt("B1", "hoeren").teile[3].letters, ["a", "b", "c"]);
});
await t("kind Person 1 / Person 2 / beide (C2 Hören Teil 2: a, b, c)", () => {
  const T = mt("C2", "hoeren").teile[1];
  assert.deepEqual(T.letters, ["a", "b", "c"]);
  assert.match(T.anweisung!, /\(a\).*\(b\).*\(c\)/);
});
await t("key: an MC item with two keys fails", () => { const p = clone(mt("B2", "hoeren")); p.teile[1].items[0].answer = "a,b"; assert.ok(problemsOf(p).some((x) => /not exactly one of the options/.test(x))); });
await t("key: a matching answer outside the Teil's letters fails; x outside B1 Lesen Teil 3 fails", () => {
  const p = clone(mt("C1", "lesen")); p.teile[2].items[0].answer = "k"; assert.ok(problemsOf(p).some((x) => /not in the Teil's letters/.test(x)));
  const q = clone(mt("B2", "lesen")); q.teile[2].items[0].answer = "x"; assert.ok(problemsOf(q).some((x) => /not in the Teil's letters/.test(x)));
});
await t("key: a missing WARUM fails", () => { const p = clone(mt("A1", "hoeren")); p.teile[0].items[0].why = " "; assert.ok(problemsOf(p).some((x) => /no WARUM/.test(x))); });

await t("scoring: known-right = every point; known-wrong = 0 (every level, both modules)", () => {
  for (const l of ["A1", "A2", "B1", "B2", "C1", "C2"] as Level[]) for (const m of ["lesen", "hoeren"] as ModuleKey[]) {
    const p = mt(l, m, 3);
    const max = SHAPES[l][m].reduce((a, b) => a + b, 0);
    assert.deepEqual([scoreModelltest(p, { answers: key(p) }).pointsEarned, scoreModelltest(p, { answers: key(p) }).pointsMax], [max, max]);
    assert.equal(scoreModelltest(p, { answers: wrong(p) }).pointsEarned, 0);
  }
});
await t("scoring: boundary — 18 of 30 (60%) shows percent 60 and the pass mark 60; 17 of 30 is below it", () => {
  const p = mt("B1", "hoeren");
  const k = key(p), ids = Object.keys(k);
  const at = (n: number) => Object.fromEntries(ids.map((id, i) => [id, i < n ? k[id] : ""]));
  const s18 = scoreModelltest(p, { answers: at(18) }), s17 = scoreModelltest(p, { answers: at(17) });
  assert.equal(s18.pointsEarned, 18); assert.equal(s17.pointsEarned, 17);
  const e18 = fractionToModuleScore("B1", s18.fraction)!, e17 = fractionToModuleScore("B1", s17.fraction)!;
  assert.equal(e18.percent, 60); assert.equal(e18.passThreshold, 60); assert.ok(e17.percent < 60);
});
await t("scoring: unanswered and unknown ids score nothing; case and letters are exact", () => {
  const p = mt("A2", "lesen");
  assert.equal(scoreModelltest(p, { answers: {} }).pointsEarned, 0);
  assert.equal(scoreModelltest(p, { answers: { nope: "a", "t1-1": "A" } }).pointsEarned, p.teile[0].items[0].answer === "A" ? 1 : 0);
});
await t("scoring: malformed submissions are refused (nothing scored)", () => {
  const p = mt("C2", "lesen");
  for (const bad of [null, "x", { answers: "a" }, { answers: { "t1-1": ["a"] } }, { answers: { "t1-1": 3 } }, { answers: { "t1-1": "a".repeat(40) } }, { answers: {}, extra: 1 }]) assert.throws(() => scoreModelltest(p, bad), `${JSON.stringify(bad)}`);
});
await t("scoring: the submit route's Lesen and Hören handlers score a Modelltest from its keys (no AI)", async () => {
  for (const m of ["lesen", "hoeren"] as ModuleKey[]) {
    const p = mt("B2", m);
    const h = MODULE_HANDLERS[m === "lesen" ? "LESEN" : "HOEREN"];
    assert.equal(h.mode, "DETERMINISTIC");
    const r = await h.run({ payload: p, response: { answers: key(p) }, userId: "u", level: "B2" });
    assert.equal(r.pointsEarned, 30); assert.equal(r.pointsMax, 30); assert.equal(r.telemetry, undefined);
  }
});
await t("keys server-side: the client copy has no key, no WARUM, no Hören script; Lesen keeps its texts", () => {
  const h = sanitizeModelltest(mt("C1", "hoeren")), l = sanitizeModelltest(mt("C1", "lesen"));
  const hj = JSON.stringify(h);
  assert.ok(!/"answer"|"why"|"body"/.test(hj));
  assert.ok(h.teile.every((x) => x.texts.every((y) => y.audio === true)));
  assert.ok(!/"answer"|"why"/.test(JSON.stringify(l)));
  assert.ok(l.teile[0].texts[0].body!.length > 100);
});
await t("plays: 'zweimal' → 2, 'einmal' → 1 (from the Teil heading)", () => { assert.equal(playsFor("Teil 1 · … · jeder Text zweimal"), 2); assert.equal(playsFor("Teil 2 · … · einmal hören"), 1); });
await t("after submit: the review shows the learner's answer, the right answer and the WARUM", () => {
  const p = mt("A1", "lesen");
  const first = p.teile[0].items[0];
  const r = reviewModelltest(p, { answers: { [first.id]: first.answer } });
  assert.equal(r.total, 15); assert.equal(r.correct, 1);
  const row = r.teile[0].rows[0];
  assert.ok(row.ok); assert.equal(row.why, first.why); assert.match(row.correct, /richtig|falsch/);
  assert.equal(r.teile[2].rows[0].your, "—");
});
await t("packs: 145 units; A1 forms have 5 details; C2 Umformulieren has 10 passages each; every unit has a model view", () => {
  const all = (["A1", "A2", "B1", "B2", "C1", "C2"] as Level[]).flatMap((l) => packUnits(l));
  assert.equal(all.length, 145);
  assert.equal(all.filter((u) => u.kind === "form").length, 5);
  assert.ok(all.filter((u) => u.kind === "rewrite").every((u) => u.rewrite!.length === 10));
  assert.ok(all.every((u) => u.model.length > 0));
});
await t("packs: the A1 form check is deterministic (case, spaces, commas; a bracketed note is optional)", () => {
  assert.ok(formMatches("50667 köln", "50667 Köln")); assert.ok(formMatches("Bahnhofstraße 5 Leipzig", "Bahnhofstraße 5, Leipzig"));
  assert.ok(formMatches("3", "3 (zwei Erwachsene, ein Kind)")); assert.ok(!formMatches("4", "3 (zwei Erwachsene, ein Kind)")); assert.ok(!formMatches("", "Portugal"));
});
await t("listen check: German numbers count as words; a different script fails", () => {
  assert.equal(deNumber(21), "einundzwanzig"); assert.equal(deNumber(1990), "eintausendneunhundertneunzig");
  assert.deepEqual(listenWords("19,90 €"), ["neunzehn", "neunzig", "euro"]);
  assert.ok(judgeClip("Der Zug fährt um vierzehn Uhr zwanzig.", "Der Zug fährt um 14 Uhr 20.").ok);
  assert.ok(!judgeClip("Der Zug fährt um vierzehn Uhr zwanzig von Gleis fünf.", "Heute regnet es im Süden den ganzen Tag.").ok);
});
await t("voices: every speaker of a clip has a different de-DE voice of the right gender; labels are not spoken", () => {
  const T = CONTENT.levels.C1.tests[1].modules.hoeren.teile[2]; // Moderator, Dr. Anna Krüger, Pfarrer Johannes Wolf, Sven Morawe
  const c = clipForText(T.texts[0], T, "k");
  const v = new Map(c.speakers.map((s) => [s.label, s]));
  assert.equal(new Set(c.speakers.map((s) => s.voice)).size, c.speakers.length);
  assert.equal(v.get("KRÜGER")!.gender, "F"); assert.equal(v.get("WOLF")!.gender, "M"); assert.equal(v.get("MORAWE")!.gender, "M");
  for (const s of c.speakers) assert.ok((VOICES[s.gender] as readonly string[]).includes(s.voice));
  assert.ok(c.lines.every((l) => !/^[A-ZÄÖÜ]{3,}:/.test(l.text)));
  const live = clipForLive("Frau: Guten Tag. Mann: Hallo!", [{ role: "Frau", voice: "nova" }, { role: "Mann", voice: "echo" }], "x");
  assert.deepEqual(live.lines.map((l) => l.text), ["Guten Tag.", "Hallo!"]);
  assert.ok(VOICES.F.includes(live.lines[0].voice as never) && VOICES.M.includes(live.lines[1].voice as never));
});
await t("owner write plan: fresh → 60 creates; equal → already; drifted → BLOCKED; a twin title → BLOCKED; a failed clip → inactive / deactivate", () => {
  const ok = () => true;
  const target = targetRows(ok);
  assert.equal(target.length, 60);
  assert.equal(decide(target, [], ok).filter((d) => d.kind === "create").length, 60);
  const asLive = (r: (typeof target)[number]): LiveRow => ({ id: r.id, level: r.level, module: r.module, taskType: r.taskType, title: r.title, prompt: r.prompt, payload: JSON.parse(JSON.stringify(r.payload)), topicTag: r.topicTag, timeLimitSeconds: r.timeLimitSeconds, active: r.active });
  const live = target.map(asLive);
  assert.equal(decide(target, live, ok).filter((d) => d.kind === "already").length, 60);
  const drift = clone(live); (drift[0].payload as { test: number }).test = 9;
  assert.equal(decide(target, drift, ok).filter((d) => d.kind === "blocked").length, 1);
  const twin = [{ ...live[3], id: "someone-else" }];
  assert.match(JSON.stringify(decide(target, twin, ok).find((d) => d.kind === "blocked")), /already live as someone-else/);
  const bad = targetRows(() => false); // every clip failed: every Hören test is written inactive, Lesen is not affected
  assert.ok(bad.filter((r) => r.module === "HOEREN").every((r) => !r.active)); assert.ok(bad.filter((r) => r.module === "LESEN").every((r) => r.active));
  const hoerenLive: LiveRow = { id: "liveH", level: "A1", module: "HOEREN", taskType: "HOEREN_DETAIL", title: "x", prompt: "", payload: { audioScript: "Hallo.", speakers: [{ role: "Ansage", voice: "alloy" }] }, topicTag: "alltag", timeLimitSeconds: 0, active: true };
  assert.equal(decide([], [hoerenLive], () => false)[0].kind, "deactivate");
  assert.equal(decide([], [hoerenLive], () => true).length, 0);
});
await t("every RR-420 gate PASSES on the shipped state", () => {
  const bad = Object.entries(GATES).map(([n, g]) => [n, g()] as const).filter(([, p]) => p.length);
  assert.deepEqual(bad.map(([n, p]) => `${n}: ${p.slice(0, 3).join(" | ")}`), []);
});

await t("RR-424: the Modelltest test page and result page render the trademark line (RR420_TRADEMARK)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../src/app/(app)/practice/session/[sessionId]/page.tsx", import.meta.url), "utf8");
  assert.match(src, /import \{[^}]*\bRR420_TRADEMARK\b[^}]*\} from "@\/lib\/rr420\/labels"/, "the session page imports RR420_TRADEMARK");
  const scored = src.slice(src.indexOf('if (current.status === "SCORED")'), src.indexOf("\n  return (", src.indexOf('if (current.status === "SCORED")')));
  const testPage = src.slice(src.lastIndexOf("\n  return ("));
  const rendersLine = (block: string) => /isModelltest\([^)]*\)\s*&&\s*<p className="text-xs text-almi-text-muted">\{RR420_TRADEMARK\}<\/p>/.test(block);
  assert.ok(rendersLine(scored), "the result page (SCORED step) renders the trademark line for a Modelltest");
  assert.ok(rendersLine(testPage), "the test page (IN_PROGRESS step) renders the trademark line for a Modelltest");
  const completed = src.slice(src.indexOf('if (session.status === "COMPLETED")'), src.indexOf("const current ="));
  assert.match(completed, /isModelltest\(a\.item\.payload\)\)\s*&&\s*<p className="[^"]*text-xs text-almi-text-muted">\{RR420_TRADEMARK\}<\/p>/, "the session result page (after 'See results') renders the trademark line for a Modelltest");
});

console.log(`RR-420 tests: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
