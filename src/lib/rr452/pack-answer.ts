// RR-452 · a Schreiben pack task shows its model answers only after the learner has written an attempt: at least
// MIN_PACK_WORDS words (the shared rule, src/lib/rr452/words.ts). Before, one character ("x") was enough to reveal them.
import { countWords } from "./words";

export const MIN_PACK_WORDS = 5;
export const packAnswerReady = (text: string) => countWords(text) >= MIN_PACK_WORDS;
