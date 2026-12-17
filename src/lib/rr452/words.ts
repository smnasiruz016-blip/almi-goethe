// RR-452 · ONE word count for every counter and grader. Before, two rules ran side by side: the writing composers and both
// graders split on whitespace (so a lone "—", "-" or "…" counted as a word), while the pack form and the model answers counted
// only tokens with a letter or a digit, so the learner's counter and the model answer's "N words" disagreed on the same text.
// Now a word is a whitespace-separated token that contains at least one letter or digit, everywhere: the composers, the pack
// form, the Schreiben grader, the exam productive grader and the model answers (src/lib/factory/pack.ts countWords).
export function countWords(text: string): number {
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}
