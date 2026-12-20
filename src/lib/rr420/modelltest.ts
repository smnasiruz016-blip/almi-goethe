/**
 * RR-420 GZ-03 / GZ-05 · a Modelltest attempt: what the client may see before submit, the deterministic score, and the review
 * shown after submit (the learner's answer, the right answer and the WARUM text).
 *
 * The keys (`answer`) and the explanations (`why`) never leave the server before submit, and a Hören script (`body`) never leaves it
 * at all: the client gets the questions and a reference to the clip, and the audio route serves the clip.
 */
import { z } from "zod";
import type { MtItem, MtKind, MtPayload } from "./content";
import { fixTeile } from "@/lib/rr482/official";

/**
 * RR-482 · the live rows of 15 Modelltests carry a format error (B2 Lesen Teil 2/3 swapped; B2 Hören Teil 2 and A2 Hören Teil 2 with
 * the wrong play count). Every reader puts the Teile in the official order and play count (item ids stay, so stored answers still match).
 * RR-482 round 2 (owner GREEN, 20 Dec 2026): the 15 stored rows were corrected in the database (scripts/rr482/fix-modelltest-format.ts) and
 * the RR-420 row builder now builds the official form, so a correct payload passes through unchanged and this stays as a guard.
 */
export function officialOrder(p: MtPayload): MtPayload {
  return { ...p, teile: fixTeile(p.level, p.module, p.teile) };
}

export type ClientItem = { id: string; kind: MtKind; stem: string; options?: { id: string; text: string }[]; text: number };
export type ClientText = { id?: string; title: string; body?: string; audio?: true };
export type ClientTeil = {
  n: number;
  head: string;
  anweisung?: string;
  thema?: string;
  frage?: string;
  personen?: string;
  texts: ClientText[];
  ads: { id: string; text: string }[];
  opinions: { n: number; who: string; text: string }[];
  letters: string[];
  /** how often the learner may play each text of this Teil (from its heading: "zweimal" → 2, "einmal" → 1) */
  plays: number;
  /** RR-482: this Teil has a spoken instruction (served by the audio route with ?intro=1) and a reading time in seconds */
  intro?: true;
  readSeconds?: number;
  items: ClientItem[];
};
export type ClientModelltest = { format: MtPayload["format"]; level: string; module: MtPayload["module"]; test: number; teile: ClientTeil[] };

export const playsFor = (head: string) => (/zweimal/i.test(head) ? 2 : /einmal/i.test(head) ? 1 : 2);

/** the client copy: every key, every WARUM and every Hören script removed */
export function sanitizeModelltest(raw: MtPayload): ClientModelltest {
  const p = officialOrder(raw);
  return {
    format: p.format,
    level: p.level,
    module: p.module,
    test: p.test,
    teile: p.teile.map((t) => {
      const c: ClientTeil = {
        n: t.n,
        head: t.head,
        texts: t.texts.map((x) => {
          const o: ClientText = { title: x.title };
          if (x.id !== undefined) o.id = x.id;
          if (p.module === "hoeren") o.audio = true;
          else o.body = x.body;
          return o;
        }),
        ads: t.ads,
        opinions: t.opinions,
        letters: t.letters,
        plays: playsFor(t.head),
        items: t.items.map((i) => {
          const ci: ClientItem = { id: i.id, kind: i.kind, stem: i.stem, text: i.text };
          if (i.options) ci.options = i.options;
          return ci;
        }),
      };
      for (const k of ["anweisung", "thema", "frage", "personen"] as const) if (t[k] !== undefined) c[k] = t[k];
      if (p.module === "hoeren" && t.intro?.length) c.intro = true;
      if (typeof t.readSeconds === "number") c.readSeconds = t.readSeconds;
      return c;
    }),
  };
}

export const modelltestResponseSchema = z.object({ answers: z.record(z.string(), z.string().max(20)) }).strict();
export type ModelltestResponse = z.infer<typeof modelltestResponseSchema>;

const allItems = (p: MtPayload) => p.teile.flatMap((t) => t.items);

/** one point per item, compared exactly with the key (a letter, R/F or Ja/Nein); an unanswered item scores 0 */
export function scoreModelltest(p: MtPayload, response: unknown) {
  const r = modelltestResponseSchema.parse(response); // malformed → throws; nothing is scored or stored
  const detail = allItems(p).map((i) => ({ id: i.id, correct: (r.answers[i.id] ?? "").trim() === i.answer }));
  const correct = detail.filter((d) => d.correct).length;
  const max = detail.length;
  return { pointsEarned: correct, pointsMax: max, fraction: max ? correct / max : 0, detail };
}

const RF: Record<string, string> = { R: "richtig", F: "falsch" };
function display(t: MtPayload["teile"][number], i: MtItem, v: string): string {
  if (!v) return "—";
  if (i.kind === "MC") return `${v}) ${i.options?.find((o) => o.id === v)?.text ?? ""}`.trim();
  if (i.kind === "RF") return RF[v] ?? v;
  if (i.kind === "JN") return v;
  if (v === "x") return "x (keine Anzeige passt)";
  const ad = t.ads.find((a) => a.id === v)?.text ?? t.texts.find((x) => x.id === v)?.title;
  return ad ? `${v}) ${ad}` : v;
}

export type ReviewTeil = { n: number; head: string; rows: { id: string; stem: string; your: string; correct: string; ok: boolean; why: string }[] };

/** after submit only: per Teil, the learner's answer, the right answer and the WARUM */
export function reviewModelltest(raw: MtPayload, response: unknown): { teile: ReviewTeil[]; correct: number; total: number } {
  const p = officialOrder(raw);
  const answers = ((response as { answers?: Record<string, unknown> } | null)?.answers ?? {}) as Record<string, unknown>;
  const teile = p.teile.map((t) => ({
    n: t.n,
    head: t.head,
    rows: t.items.map((i) => {
      const v = typeof answers[i.id] === "string" ? String(answers[i.id]).trim() : "";
      return { id: i.id, stem: i.stem, your: display(t, i, v), correct: display(t, i, i.answer), ok: v === i.answer, why: i.why };
    }),
  }));
  const rows = teile.flatMap((t) => t.rows);
  return { teile, correct: rows.filter((r) => r.ok).length, total: rows.length };
}
