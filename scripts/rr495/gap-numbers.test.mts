// RR-495 · a gap-fill answer that is a number counts whether the learner writes the word or the digits (the TestDaF Hören keys
// "sechs", "acht", "zwei", "vier", "15"). Found by the blind re-solve: "8" for the key "acht" was marked wrong.
//   npx tsx scripts/rr495/gap-numbers.test.mts
import { markObjective, type AnswerKey } from "../../src/lib/goethe/tasks/objective";

const cases: [string, string, boolean][] = [
  ["acht", "8", true], ["acht", "acht", true], ["acht", "Acht.", true], ["15", "fünfzehn", true], ["sechs", "6", true],
  ["zwei", "2", true], ["vier", "4 ", true], ["acht", "7", false], ["acht", "achtzehn", false], ["belegt", "belegt", true], ["belegt", "8", false],
];
let failed = 0;
for (const [key, given, want] of cases) {
  const k: AnswerKey[] = [{ id: "g", answer: key, exact: false }];
  const got = (markObjective(k, { answers: { g: given } }).detail as { correct: boolean }[])[0].correct;
  if (got !== want) { failed++; console.log(`FAIL key "${key}" given "${given}": marked ${got}, expected ${want}`); }
}
// an option id is still an exact match (a "1" is never option "eins")
if (markObjective([{ id: "m", answer: "a", exact: true }], { answers: { m: "a" } }).pointsEarned !== 1) { failed++; console.log("FAIL exact id"); }
console.log(`RR-495 gap numbers: ${cases.length + 1 - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
