/**
 * RR-420 GZ-06 · free pre-rendered Hören audio with the Edge de-DE voices (no key, no account, no cost).
 *
 * A clip is a list of LINES, each spoken by one voice. The text of a line is exactly the script's text with the speaker label taken
 * off ("FRAU: Guten Tag" → "Guten Tag"); nothing is reworded, added or dropped. A clip's id is the sha256 of its lines (voice + text),
 * so a changed script can never be served by an old clip: it gets a new id, which has no file until it is rendered and checked.
 *
 * Voices: every speaker in one clip gets a DIFFERENT voice of the speaker's gender (four female, four male de-DE voices). The gender
 * comes from the role (FRAU, MODERATORIN …), from the script and the Teil's list of people ("Frau Dr. Krüger", "Herr Schuster"),
 * or, for the live bank, from the voice the live item already gave the role (nova/shimmer = female, echo/onyx/fable = male).
 *
 * Pure: no network, no file access, so the gates and the audio route can both use it.
 */
import { createHash } from "node:crypto";
import type { RawTeil, RawText } from "./content";

export const VOICES = {
  F: ["de-DE-KatjaNeural", "de-DE-AmalaNeural", "de-DE-SeraphinaMultilingualNeural", "de-DE-TanjaNeural"],
  M: ["de-DE-ConradNeural", "de-DE-KillianNeural", "de-DE-FlorianMultilingualNeural", "de-DE-ChristophNeural"],
} as const;
export type Gender = "F" | "M";
export type Line = { voice: string; text: string };
export type Clip = { id: string; lines: Line[]; speakers: { label: string; gender: Gender; voice: string }[] };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const clipIdOf = (lines: Line[]) => sha(JSON.stringify(lines.map((l) => [l.voice, l.text]))).slice(0, 24);
/** what the clip says, in order: the listen check compares the transcript with this */
export const spokenText = (lines: Line[]) => lines.map((l) => l.text).join("\n");

/** a speaker label: upper-case letters (umlauts and Ç/Ş/Ğ/İ too), spaces, dots or hyphens, then a colon, at the start of a line */
export const LABEL = /^([A-ZÄÖÜÇŞĞİ][A-ZÄÖÜÇŞĞİ .\-]*):\s+/;

const GENERIC: Record<string, Gender> = {
  FRAU: "F", MANN: "M", MODERATORIN: "F", MODERATOR: "M", INTERVIEWERIN: "F", INTERVIEWER: "M", SPRECHERIN: "F", SPRECHER: "M",
  REFERENTIN: "F", REFERENT: "M",
};
/** first names the content uses for speakers without "Frau"/"Herr" (C1 discussions list them in the Teil's people; the C2 friends) */
const FIRST_NAMES: Record<string, Gender> = {
  thomas: "M", lara: "F", michael: "M", anna: "F", johannes: "M", sven: "M", peter: "M", katrin: "F", benno: "M", carla: "F",
  jonas: "M", elif: "F", hannah: "F", martin: "M", ralf: "M", tobias: "M", clara: "F", niklas: "M", selin: "F", mira: "F",
  tanja: "F", paul: "M", ines: "F", lena: "F", malte: "M",
};

const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** the gender of a named speaker: "Frau/Herr <Name>" in the Teil's people, instruction or script; else the first name before it */
export function genderOf(label: string, rawContext: string): Gender | null {
  if (GENERIC[label]) return GENERIC[label];
  // the upper-case label of "Yıldırım" is "YILDIRIM": fold the dotless ı / dotted İ so the two meet (only for this lookup)
  const context = rawContext.replace(/ı/g, "i").replace(/İ/g, "I");
  const name = label.replace(/İ/g, "I").split(/\s+/).map(cap).join(" ");
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // (?![\p{L}]) instead of \b after the name: \b is ASCII-only, so it fails after "Koç" or "Yıldırım"
  const title = new RegExp(`\\b(Frau|Herrn?)\\b(?:\\s+(?:Dr\\.|Doktor|Prof\\.|Professor|Professorin|Doktorin))*\\s+(?:[A-ZÄÖÜ][a-zäöüß]+\\s+)?${esc}(?![\\p{L}])`, "giu");
  const seen = new Set<Gender>();
  for (const m of context.matchAll(title)) seen.add(/^frau$/i.test(m[1]) ? "F" : "M");
  if (seen.size === 1) return [...seen][0];
  if (FIRST_NAMES[name.toLowerCase()]) return FIRST_NAMES[name.toLowerCase()];
  // "Prof. Dr. Thomas Ried", "Lara Becker (…)": the first name right before the surname
  const before = new RegExp(`\\b([A-ZÄÖÜ][a-zäöüß]+)\\s+${esc}(?![\\p{L}])`, "gu");
  const g = new Set<Gender>();
  for (const m of context.matchAll(before)) { const f = FIRST_NAMES[m[1].toLowerCase()]; if (f) g.add(f); }
  return g.size === 1 ? [...g][0] : null;
}

const offsetOf = (key: string) => parseInt(sha(key).slice(0, 8), 16) % 4;

/** give each speaker (in order of first appearance) its own voice of its gender */
export function assignVoices(speakers: { label: string; gender: Gender }[], key: string): Map<string, string> {
  const next: Record<Gender, number> = { F: offsetOf(key + "F"), M: offsetOf(key + "M") };
  const used: Record<Gender, number> = { F: 0, M: 0 };
  const out = new Map<string, string>();
  for (const s of speakers) {
    if (out.has(s.label)) continue;
    if (used[s.gender] >= VOICES[s.gender].length) throw new Error(`${key}: more than ${VOICES[s.gender].length} ${s.gender} speakers in one clip`);
    out.set(s.label, VOICES[s.gender][(next[s.gender] + used[s.gender]) % 4]);
    used[s.gender]++;
  }
  return out;
}

/** A new (RR-420) Hören text: every non-empty script line is one spoken line; a line without a label continues the speaker before it. */
export function clipForText(text: RawText, teil: Pick<RawTeil, "personen" | "anweisung">, key: string): Clip {
  const rows: { label: string; text: string }[] = [];
  for (const raw of text.body.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const m = LABEL.exec(l);
    if (m) rows.push({ label: m[1].trim(), text: l.slice(m[0].length).trim() });
    else if (rows.length) rows.push({ label: rows[rows.length - 1].label, text: l });
    else throw new Error(`${key}: the script's first line has no speaker label: "${l.slice(0, 60)}"`);
  }
  if (!rows.length) throw new Error(`${key}: empty script`);
  const context = [teil.personen ?? "", teil.anweisung ?? "", text.title, text.body].join("\n");
  const speakers: { label: string; gender: Gender }[] = [];
  for (const r of rows) {
    if (speakers.some((s) => s.label === r.label)) continue;
    const g = genderOf(r.label, context);
    if (!g) throw new Error(`${key}: cannot tell the gender of speaker ${r.label}`);
    speakers.push({ label: r.label, gender: g });
  }
  const voices = assignVoices(speakers, key);
  const lines = rows.map((r) => ({ voice: voices.get(r.label)!, text: r.text }));
  if (lines.some((l) => !l.text)) throw new Error(`${key}: a speaker turn with no words`);
  return { id: clipIdOf(lines), lines, speakers: speakers.map((s) => ({ ...s, voice: voices.get(s.label)! })) };
}

// ───────────────────────── the live bank (scripts/seed/hoeren.ts, 96 items) ─────────────────────────

const OPENAI_GENDER: Record<string, Gender | null> = { nova: "F", shimmer: "F", echo: "M", onyx: "M", fable: "M", alloy: null };
const ROLE_GENDER = (role: string): Gender | null => {
  const r = role.toLowerCase();
  if (/^(frau|moderatorin|dozentin|kundin|verkäuferin|angestellte|reporterin|führerin|sprecherin)\b/.test(r)) return "F";
  if (/^(herr|mann|moderator|dozent|kunde|verkäufer|kellner|reporter|redner|berater|sprecher)\b/.test(r)) return "M";
  return null;
};

/**
 * A live item: the SAME split the old on-demand path made (src/lib/ai/openai.ts splitDialogue): with two or more speakers, the
 * script is cut at every "Role:" mark and the label is not spoken; with one speaker, the whole script is one line. One difference,
 * on purpose: any words BEFORE the first mark are kept (given to the first speaker), so no word of the script is dropped.
 */
export function clipForLive(script: string, speakers: { role: string; voice: string }[], key: string): Clip {
  const genderFor = (s: { role: string; voice: string }, i: number): Gender => OPENAI_GENDER[s.voice] ?? ROLE_GENDER(s.role) ?? (i % 2 ? "M" : "F");
  const sp = speakers.map((s, i) => ({ label: s.role, gender: genderFor(s, i) }));
  if (!sp.length) sp.push({ label: "Sprecher", gender: "F" });
  let rows: { label: string; text: string }[] = [];
  if (sp.length >= 2) {
    const esc = sp.map((s) => s.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${esc.join("|")})\\s*:\\s*`, "gi");
    const marks: { role: string; at: number; end: number }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(script)) !== null) marks.push({ role: m[1], at: m.index, end: m.index + m[0].length });
    if (marks.length >= 2) {
      const pre = script.slice(0, marks[0].at).trim();
      if (pre) rows.push({ label: sp[0].label, text: pre });
      marks.forEach((mk, i) => {
        const text = script.slice(mk.end, i + 1 < marks.length ? marks[i + 1].at : script.length).trim();
        const label = sp.find((s) => s.label.toLowerCase() === mk.role.toLowerCase())?.label ?? sp[0].label;
        if (text) rows.push({ label, text });
      });
    }
  }
  if (!rows.length) rows = [{ label: sp[0].label, text: script.trim() }];
  const used = sp.filter((s) => rows.some((r) => r.label === s.label));
  const voices = assignVoices(used, key);
  const lines = rows.map((r) => ({ voice: voices.get(r.label)!, text: r.text }));
  return { id: clipIdOf(lines), lines, speakers: used.map((s) => ({ ...s, voice: voices.get(s.label)! })) };
}

/** the stable key a clip's voices are drawn from (a Modelltest text, or a live item by its bank key) */
export const newKey = (level: string, test: number, teil: number, text: number) => `${level}-t${test}-hoeren-teil${teil}-text${text + 1}`;
export const liveKey = (level: string, taskType: string, title: string) => `live:${level}:${taskType}:${title}`;

/** where a checked clip is served from (a static file; the route only redirects to it) */
export const clipUrl = (id: string) => `/audio/goethe/${id}.mp3`;
