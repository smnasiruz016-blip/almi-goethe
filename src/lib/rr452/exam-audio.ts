/**
 * RR-452 · the exam engines' Hörverstehen audio (TestDaF, telc B1/B2/C1 Hochschule, DTZ, DSH, ÖSD B1): 113 items that showed
 * only a transcript ("Audio kommt bald"). Each item's listening text is pre-rendered ONCE with the free Edge voices
 * de-DE-KatjaNeural (women) and de-DE-ConradNeural (men), never at runtime, and served as a static mp3.
 *
 * What is spoken is EXACTLY the script without its labels: a speaker label ("MODERATORIN:", "Frau Klein:", "Studentin:"), a
 * block heading ("Text 3", "Mitteilung 2") or a text-type tag ("Ansage:", "Durchsage:") is never read aloud. "Achtung:" and
 * "Kurze Info:" open the announcement itself, so they ARE spoken. The TestDaF "Fehler in der Zusammenfassung" summary is the
 * learner's written sheet, not audio: it is cut off and stays on screen.
 *
 * An item's audio is a list of PARTS, in order: one part for a single text, one per heading ("Mitteilung 1" …) or per segment
 * ("Person 1" …). Each part is one clip, whose id is the sha256 of its lines (voice, pitch, text): a changed script gets a new
 * id, which has no file until it is rendered and listen-checked, so an old clip can never be served for a new text.
 *
 * Voices: with two voices only, the second speaker of the same gender in one clip is the same voice at a different pitch, so a
 * dialogue between two men (or two women) can still be told apart. Pure: no network, no file access.
 */
import { createHash } from "node:crypto";
import { genderOf, type Gender } from "@/lib/rr420/audio";

export const EXAM_VOICE: Record<Gender, string> = { F: "de-DE-KatjaNeural", M: "de-DE-ConradNeural" };
/** the pitch of the 1st, 2nd, 3rd … speaker of one gender in one clip (null = the voice's own pitch) */
const PITCH: Record<Gender, (string | null)[]> = { F: [null, "-12Hz", "+10Hz"], M: [null, "+10Hz", "-10Hz"] };

export type ExamLine = { voice: string; pitch: string | null; text: string };
export type ExamPart = { id: string; label: string | null; lines: ExamLine[] };
type ItemLike = { exam: string; taskType: string; title: string; payload: unknown };

/** a speaker label or text-type tag at the start of a turn: up to three capitalised words, then a colon and a space */
const TURN_LABEL = /^([A-ZÄÖÜ][\p{L}.\-]*(?: [A-ZÄÖÜ][\p{L}.\-]*){0,2}):\s+/u;
/** prefixes that look like a label but are spoken: they are the first words of the announcement */
const SPOKEN_PREFIX = new Set(["Achtung", "Kurze Info", "Hinweis", "Wichtig", "Bitte beachten"]);
/** text-type tags: not a person, not spoken; the text is read by the narrator */
const TYPE_TAG = new Set(["Ansage", "Durchsage", "Nachricht", "Information"]);
/** a block heading on a line of its own */
const HEADING = /^(?:Text|Mitteilung|Aussage|Nachricht|Ansage|Durchsage) \d+$/;
/** the written summary of TestDaF "Fehler in der Zusammenfassung": shown, never spoken */
export const SUMMARY_SPLIT = /\n\s*ZUSAMMENFASSUNG:\s*/;

const GENDER: Record<string, Gender> = {
  studentin: "F", student: "M", vermieterin: "F", vermieter: "M", beraterin: "F", berater: "M", betreuerin: "F", betreuer: "M",
  sachbearbeiterin: "F", sachbearbeiter: "M", ärztin: "F", arzt: "M", mitarbeiterin: "F", mitarbeiter: "M", vortragende: "F",
  vortragender: "M", biologin: "F", biologe: "M", archivarin: "F", archivar: "M", psychologin: "F", psychologe: "M", kundin: "F",
  kunde: "M", beamtin: "F", beamter: "M", moderatorin: "F", moderator: "M", sprecherin: "F", sprecher: "M", lea: "F", tobias: "M",
  dozentin: "F", dozent: "M", professorin: "F", professor: "M", interviewerin: "F", interviewer: "M", referentin: "F", referent: "M",
  frau: "F", mann: "M", herr: "M", kollegin: "F", kollege: "M", verkäuferin: "F", verkäufer: "M", lehrerin: "F", lehrer: "M",
};

/** the gender of a labelled speaker, or null when nothing says it */
export function examGender(label: string, context: string): Gender | null {
  const words = label.toLowerCase().split(/\s+/);
  if (words[0] === "frau") return "F";
  if (words[0] === "herr" || words[0] === "herrn") return "M";
  for (const w of words) if (GENDER[w]) return GENDER[w];
  return genderOf(label.toUpperCase(), context);
}

/** first names the monologues introduce themselves with ("Hallo, hier ist Yusuf"); a new one must be added here, never guessed */
const SELF_NAMES: Record<string, Gender> = { yusuf: "M", sabine: "F", marek: "M", markus: "M" };
const SELF_INTRO = /\b(?:[Hh]ier (?:ist|spricht)|[Mm]ein Name ist|[Ii]ch heiße)\s+(?:(?:Ihre|Ihr|Ihren)\s+(Nachbarin|Nachbar|Vermieterin|Vermieter)\s+)?(Frau|Herrn?|[A-ZÄÖÜ][a-zäöüß]+)\b/u;

/** the gender an unlabelled speaker gives themselves ("hier ist Frau Roth", "hier spricht Herr Lindner", "Mein Name ist Markus",
 *  "ich bin gelernter Koch"); null when the text says nothing; throws on a first name it does not know */
export function selfGender(text: string): Gender | null {
  const m = text.match(SELF_INTRO);
  if (m) {
    if (m[1]) return /in$/.test(m[1]) ? "F" : "M";
    if (m[2] === "Frau") return "F";
    if (/^Herrn?$/.test(m[2])) return "M";
    const g = SELF_NAMES[m[2].toLowerCase()];
    if (!/^(die|das|der|ein|eine)$/i.test(m[2])) {
      if (!g) throw new Error(`a speaker introduces themselves as "${m[2]}": add the name to SELF_NAMES`);
      return g;
    }
  }
  if (/\bich bin gelernter\b/.test(text)) return "M";
  if (/\bich bin gelernte\b/.test(text)) return "F";
  return null;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const examClipId = (lines: ExamLine[]) => sha(JSON.stringify(lines.map((l) => [l.voice, l.pitch, l.text]))).slice(0, 24);
export const examClipUrl = (id: string) => `/audio/exams/${id}.mp3`;
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** the item's listening text(s), each with the label shown above its player (never spoken) */
export function listeningTexts(item: ItemLike): { label: string | null; text: string }[] {
  const p = (item.payload ?? {}) as { audioScript?: unknown; segments?: { label?: string; script: string }[] };
  if (Array.isArray(p.segments) && p.segments.length) return p.segments.map((s) => ({ label: s.label ?? null, text: s.script }));
  if (typeof p.audioScript !== "string" || !p.audioScript.trim()) return [];
  let script = p.audioScript;
  if (item.taskType === "TESTDAF_HV_FEHLER_ZUSAMMENFASSUNG") script = script.split(SUMMARY_SPLIT)[0];
  const blocks: { label: string | null; text: string }[] = [];
  let cur: { label: string | null; lines: string[] } = { label: null, lines: [] };
  for (const raw of script.split("\n")) {
    const line = raw.trim();
    if (HEADING.test(line)) {
      if (cur.lines.some((l) => l)) blocks.push({ label: cur.label, text: cur.lines.join("\n").trim() });
      cur = { label: line, lines: [] };
    } else cur.lines.push(raw);
  }
  if (cur.lines.some((l) => l.trim())) blocks.push({ label: cur.label, text: cur.lines.join("\n").trim() });
  return blocks;
}

/** the turns of one text: a new turn at each line, and at " — " / " – " when a speaker label follows */
export function turnsOf(text: string): { speaker: string | null; text: string }[] {
  const turns: { speaker: string | null; text: string }[] = [];
  let speaker: string | null = null;
  const chunks = text.split("\n").flatMap((l) => l.split(/\s+[—–]\s+(?=[A-ZÄÖÜ][\p{L}.\-]*(?: [A-ZÄÖÜ][\p{L}.\-]*){0,2}:\s)/u));
  for (const c of chunks) {
    let t = c.trim();
    if (!t) continue;
    const m = t.match(TURN_LABEL);
    if (m && !SPOKEN_PREFIX.has(m[1])) {
      t = t.slice(m[0].length).trim();
      speaker = TYPE_TAG.has(m[1]) ? null : m[1];
    }
    if (t) turns.push({ speaker, text: tidy(t) });
  }
  return turns;
}

/** the parts of an item's audio, with their voices; throws when a labelled speaker's gender cannot be told (the gate runs it) */
export function examParts(item: ItemLike): ExamPart[] {
  const texts = listeningTexts(item);
  const context = texts.map((t) => t.text).join("\n");
  const narrator: Gender = parseInt(sha(`${item.exam}|${item.title}`).slice(0, 2), 16) % 2 ? "M" : "F";
  return texts.map((t, i) => {
    const turns = turnsOf(t.text);
    const seen = new Map<string, { voice: string; pitch: string | null }>();
    const used: Record<Gender, number> = { F: 0, M: 0 };
    // a segment of several people ("Person 1", "Person 2" …): each a monologue; alternate the voices so the people differ
    // a speaker who names themselves gets that gender's voice ("hier ist Frau Roth" is never a man's voice)
    const partNarrator: Gender =
      selfGender(turns.filter((x) => x.speaker === null).map((x) => x.text).join(" ")) ??
      (texts.length > 1 ? ((i % 2 === 0) === (narrator === "F") ? "F" : "M") : narrator);
    const voiceFor = (speaker: string | null) => {
      const key = speaker ?? "∅";
      const known = seen.get(key);
      if (known) return known;
      let g: Gender | null = speaker ? examGender(speaker, context) : partNarrator;
      if (!g) throw new Error(`${item.exam} "${item.title}": cannot tell the gender of speaker "${speaker}"`);
      const pitch = PITCH[g][Math.min(used[g]++, PITCH[g].length - 1)];
      const v = { voice: EXAM_VOICE[g], pitch };
      seen.set(key, v);
      return v;
    };
    const lines = turns.map((x) => ({ ...voiceFor(x.speaker), text: x.text }));
    return { id: examClipId(lines), label: t.label, lines };
  });
}

/** what a part says, in order: the listen check compares the transcript with this */
export const spokenOf = (p: ExamPart) => p.lines.map((l) => l.text).join("\n");
