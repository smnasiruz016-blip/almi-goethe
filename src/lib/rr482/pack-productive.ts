/**
 * RR-482 gap 5 · Schreiben and Sprechen of the six pack mocks (GB1-M01..M03, GB2-M01..M03), as app content (no database rows).
 *
 * The TASK (shown before the learner submits) and the MODELS (shown only after) are the pack's own text, unchanged. The pass-level
 * models carry deliberate mistakes (the pack marks them "absichtliche_fehler": true, or lists them under "fehler"); they are shown
 * as they are, labelled, and never corrected. Model conversations and talks are pre-rendered with free Edge voices (audio.ts).
 * Pure: reads only the two JSON files.
 */
import { packMockSlug, rawPackMock, PACK_MOCKS, type PackLevel, type PackMockRef } from "./pack-mocks";
import { rr482Clip, type SpokenLine } from "./audio";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export type WriteTask = { n: number; kind: string; words: string; minutes?: number; points?: number; situation: string; anweisung?: string; punkte: string[]; hinweis?: string; criteria?: string[] };
export type WriteModel = { n: number; full: { text: string; notes?: string; words?: number }; pass: { text: string; notes?: string; words?: number; estimate?: string; mistakes?: { original: string; korrektur: string; typ: string }[] } };
export type SpeakTeil = { n: number; title: string; time?: string; points?: number; anweisung?: string; situation?: string; punkte?: string[]; themen?: { id: string; title: string; points: string[] }[]; frage?: string };
export type SpeakModel = { n: number; title: string; body: string; lines: SpokenLine[]; notes?: string };
export type Productive = {
  ref: PackMockRef; slug: string; title: string;
  schreiben: { minutes: number; scoring?: string; tasks: WriteTask[]; models: WriteModel[] };
  sprechen: { prepMinutes: number; time: string; scoring?: string; teile: SpeakTeil[]; models: SpeakModel[] };
};

/** the model-speaker voices (the pack names no voices for Sprechen): candidate A, candidate B, the examiner */
export const SPEAKER_VOICES: Record<string, string> = { A: "de-DE-KatjaNeural", B: "de-DE-ConradNeural", "PRÜFERIN": "de-DE-AmalaNeural", "PRÜFER": "de-DE-KillianNeural" };
const voiceOf = (who: string) => SPEAKER_VOICES[who] ?? (/B\b/.test(who) ? SPEAKER_VOICES.B : SPEAKER_VOICES.A);
const dialog = (lines: Any[]): SpokenLine[] => lines.map((l: Any) => ({ voice: voiceOf(String(l.sprecher)), text: String(l.text) }));
const bodyOf = (lines: Any[]) => lines.map((l: Any) => `${l.sprecher}: ${l.text}`).join("\n");
const paras = (voice: string, text: string): SpokenLine[] => String(text).split(/\n\s*\n/).map((t) => ({ voice, text: t.trim() })).filter((l) => l.text);

function b1(m: Any, r: PackMockRef): Productive {
  const S = m.schreiben, P = m.sprechen;
  const models: SpeakModel[] = [];
  for (const t of P.teile) {
    if (t.modellgespraech?.length) models.push({ n: t.teil, title: `Teil ${t.teil} · Modellgespräch`, body: bodyOf(t.modellgespraech), lines: dialog(t.modellgespraech) });
    for (const th of t.themen ?? []) if (th.modellpraesentation) models.push({ n: t.teil, title: `Teil ${t.teil} · Modellpräsentation Thema ${th.thema}: ${th.titel}`, body: th.modellpraesentation, lines: paras(th.thema === "B" ? SPEAKER_VOICES.B : SPEAKER_VOICES.A, th.modellpraesentation) });
  }
  return {
    ref: r, slug: packMockSlug(r), title: String(m.titel ?? r.mock),
    schreiben: {
      minutes: S.zeit_min,
      tasks: S.aufgaben.map((a: Any) => ({ n: a.aufgabe, kind: a.textsorte, words: `ca. ${a.woerter_ca} Wörter`, minutes: a.zeit_min_empfohlen, points: a.punkte_max, situation: a.situation, anweisung: a.anweisung, punkte: a.inhaltspunkte ?? [] })),
      models: S.aufgaben.map((a: Any) => ({
        n: a.aufgabe,
        full: { text: a.modell_voll.text, notes: a.modell_voll.notizen, words: a.modell_voll.woerter },
        pass: { text: a.modell_bestanden.text, notes: a.modell_bestanden.notizen, words: a.modell_bestanden.woerter, estimate: a.modell_bestanden.einschaetzung ? `${a.modell_bestanden.einschaetzung.punkte_geschaetzt} von ${a.modell_bestanden.einschaetzung.von} Punkten (Schätzung des Pakets)` : undefined },
      })),
    },
    sprechen: {
      prepMinutes: P.vorbereitung_min, time: `${P.zeit_min} Minuten · ${P.form}`,
      scoring: P.bewertung ? Object.entries(P.bewertung.punkte).map(([k, v]) => `${k}: ${v}`).join(" · ") : undefined,
      teile: P.teile.map((t: Any) => ({
        n: t.teil, title: t.titel, time: t.dauer_min, points: t.punkte_max, anweisung: t.anweisung ?? t.aufgabenkarte?.anweisung ?? t.hinweis,
        situation: t.aufgabenkarte?.situation, punkte: t.aufgabenkarte?.punkte,
        themen: t.themen?.map((th: Any) => ({ id: th.thema, title: th.titel, points: th.folien })),
      })),
      models,
    },
  };
}

function b2(m: Any, r: PackMockRef): Productive {
  const S = m.schreiben, P = m.sprechen;
  const models: SpeakModel[] = [];
  for (const t of P.teile) {
    for (const v of t.modellvortraege ?? []) {
      const lines = paras(/B\b/.test(v.sprecher) ? SPEAKER_VOICES.B : SPEAKER_VOICES.A, v.vortrag);
      const extra = [v.rueckmeldung_und_frage_partner, v.antwort].filter(Boolean).map(String);
      if (extra[0]) lines.push({ voice: /B\b/.test(v.sprecher) ? SPEAKER_VOICES.A : SPEAKER_VOICES.B, text: extra[0] });
      if (extra[1]) lines.push({ voice: /B\b/.test(v.sprecher) ? SPEAKER_VOICES.B : SPEAKER_VOICES.A, text: extra[1] });
      models.push({ n: t.teil, title: `Teil ${t.teil} · Modellvortrag Thema ${v.thema} (${v.sprecher})`, body: [v.vortrag, ...extra.map((x, i) => (i === 0 ? `Rückmeldung und Frage: ${x}` : `Antwort: ${x}`))].join("\n\n"), lines });
    }
    if (t.modelldiskussion?.length) models.push({ n: t.teil, title: `Teil ${t.teil} · Modelldiskussion`, body: bodyOf(t.modelldiskussion), lines: dialog(t.modelldiskussion), notes: t.anmerkungen });
  }
  return {
    ref: r, slug: packMockSlug(r), title: String(m.titel ?? r.mock),
    schreiben: {
      minutes: S.minuten, scoring: S.punkte,
      tasks: S.teile.map((t: Any) => ({ n: t.teil, kind: t.typ, words: String(t.woerter_ziel), minutes: t.minuten, situation: t.situation, punkte: t.inhaltspunkte ?? [], hinweis: t.hinweis, criteria: t.bewertungskriterien })),
      models: S.teile.map((t: Any) => ({
        n: t.teil,
        full: { text: t.modell_volle_punktzahl.text, notes: t.modell_volle_punktzahl.anmerkungen, words: t.modell_volle_punktzahl.woerter },
        pass: { text: t.modell_bestanden.text, notes: t.modell_bestanden.anmerkungen, words: t.modell_bestanden.woerter, mistakes: t.modell_bestanden.fehler },
      })),
    },
    sprechen: {
      prepMinutes: P.vorbereitung_min, time: String(P.dauer_min), scoring: P.punkte,
      teile: P.teile.map((t: Any) => ({
        n: t.teil, title: t.typ, time: t.dauer, anweisung: t.anweisung, frage: t.frage, punkte: t.stichpunkte,
        themen: t.themen?.map((th: Any) => ({ id: th.nr, title: th.titel, points: th.leitpunkte })),
      })),
      models,
    },
  };
}

export function productiveOf(r: PackMockRef): Productive {
  const m = rawPackMock(r);
  return r.level === "B1" ? b1(m, r) : b2(m, r);
}
export const productiveBySlug = (slug: string) => {
  const r = PACK_MOCKS.find((x) => packMockSlug(x) === slug);
  return r ? productiveOf(r) : null;
};
export const allProductive = () => PACK_MOCKS.map(productiveOf);
/** the clip of a model conversation / talk (rendered once, listen-checked) */
export const modelClip = (m: SpeakModel) => rr482Clip(m.lines);
export type { PackLevel };
