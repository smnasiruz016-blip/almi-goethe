// Shared deterministic marking for the objective sub-tests (Listening + Reading).
// Both sub-tests reduce to "count correct answers out of total"; the fraction is
// correct/total, which the scale layer turns into an honest 0–500 estimate.

import { z } from "zod";
import type { TaskRunResult } from "@/lib/goethe/registry";

// The user's answers, keyed by question/gap id. MCQ → option id (string);
// gap fill / matching → typed text or selected id (string).
export const objectiveResponseSchema = z.object({
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});
export type ObjectiveResponse = z.infer<typeof objectiveResponseSchema>;

// RR-495: a number may be written as a word or in digits ("acht" = "8", "15" = "fünfzehn"); both are the same answer.
const NUMBER_WORDS: Record<string, string> = {
  null: "0", eins: "1", ein: "1", eine: "1", zwei: "2", drei: "3", vier: "4", "fünf": "5", sechs: "6", sieben: "7", acht: "8",
  neun: "9", zehn: "10", elf: "11", "zwölf": "12", dreizehn: "13", vierzehn: "14", "fünfzehn": "15", sechzehn: "16",
  siebzehn: "17", achtzehn: "18", neunzehn: "19", zwanzig: "20", "dreißig": "30", vierzig: "40", "fünfzig": "50",
  sechzig: "60", siebzig: "70", achtzig: "80", neunzig: "90", hundert: "100", einhundert: "100", tausend: "1000",
};

/** Normalise a free-text answer for lenient gap-fill comparison. */
export function normalize(s: string): string {
  const t = s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,;:!?]+$/g, "");
  return NUMBER_WORDS[t] ?? t;
}

function firstValue(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
}

export type AnswerKey = { id: string; answer: string; exact?: boolean };

/** Mark a set of answers against a key. `exact` items (MCQ/matching by id) must
 *  match exactly; the rest use lenient normalised comparison (gap fill). */
export function markObjective(
  key: AnswerKey[],
  response: ObjectiveResponse,
): TaskRunResult {
  let correct = 0;
  const detail: { id: string; correct: boolean }[] = [];
  for (const k of key) {
    const given = firstValue(response.answers[k.id]);
    const ok = k.exact
      ? given.trim() === k.answer.trim()
      : normalize(given) === normalize(k.answer);
    if (ok) correct += 1;
    detail.push({ id: k.id, correct: ok });
  }
  const total = key.length || 1;
  return {
    pointsEarned: correct,
    pointsMax: key.length,
    fraction: correct / total,
    detail,
  };
}
