/**
 * RR-482 round 3 · read-aloud audio for the 460 BAMF catalogue questions (owner GREEN, 20 Dec evening).
 *
 * Each question is rendered ONCE with a free Edge de-DE voice (edge-tts: no key, no account, no cost) and served as a static file
 * from public/audio/einb/ (like the Modelltest Hören clips in public/audio/rr482), never from inside a function and never by runtime TTS.
 * One voice per question; the voice is recorded in the manifest (src/content/rr482c/read-aloud.json).
 *
 * What is read: the question, then each answer as "Antwort 1: …" in the order shown. Answers that are only pictures or numbers
 * (the coats, flags, ballots, maps) are not read, as a picture cannot be read out; the question is.
 * A clip's id is the sha256 of ("rr482c", voice, rate, text), so a changed question never plays an old clip: the play button is shown
 * only when the manifest holds a clip whose id matches the text being shown.
 * Pure (no file access).
 */
import { createHash } from "node:crypto";
import manifest from "@/content/rr482c/read-aloud.json";

export const READ_ALOUD_VOICE = "de-DE-KatjaNeural";
export const READ_ALOUD_RATE = "-5%";
export type ReadAloudEntry = { id: string; voice: string; rate: string; bytes: number; durationSec: number; sha256: string };
export const READ_ALOUD_MANIFEST = (manifest as unknown as { clips: Record<string, ReadAloudEntry> }).clips;

// a line ends with a full stop; one that ends in a number gets a comma instead ("Antwort 3: 16." can be read as the ordinal "16th")
const endPunct = (s: string) => (/[.?!…:]$/.test(s.trim()) ? s.trim() : /\d$/.test(s.trim()) ? `${s.trim()},` : `${s.trim()}.`);
/** the answers are read only when they are words (not "1".."4" or "Bild 1".."Bild 4") */
export const answersAreWords = (options: string[]) => !options.every((o, i) => o.replace(/^Bild /, "") === String(i + 1));

/** the text one clip speaks */
export function readAloudText(stem: string, options: string[]): string {
  const lines = [endPunct(stem)];
  if (answersAreWords(options)) options.forEach((o, i) => lines.push(`Antwort ${i + 1}: ${endPunct(o)}`));
  return lines.join("\n");
}

export function readAloudId(text: string, voice = READ_ALOUD_VOICE, rate = READ_ALOUD_RATE): string {
  return createHash("sha256").update(JSON.stringify(["rr482c", voice, rate, text])).digest("hex").slice(0, 24);
}

export const readAloudFile = (id: string) => `/audio/einb/${id}.mp3`;

/** the URL of this question's clip, or null when there is none for exactly this text (then no play button is drawn) */
export function readAloudUrl(title: string, stem: string, options: string[], m: Record<string, ReadAloudEntry> = READ_ALOUD_MANIFEST): string | null {
  const e = m[title];
  if (!e) return null;
  return e.id === readAloudId(readAloudText(stem, options), e.voice, e.rate) ? readAloudFile(e.id) : null;
}
