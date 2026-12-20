/**
 * RR-420 · AlmiGoethe content v1 (beta-g, 29 Nov 2026): 6 levels × 5 Modelltests × Lesen + Hören, plus 6 Schreiben/Sprechen packs.
 * The file src/content/rr420/almigoethe_content_v1.json is the factory's file, copied byte for byte (md5 pinned in the RR-420 test).
 * This module only READS it and reshapes it; it never changes a word of the content.
 *
 * Pure (no database, no network), so every gate and test can use it.
 */
import raw from "@/content/rr420/almigoethe_content_v1.json";

export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export const RR420_LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
export type ModuleKey = "lesen" | "hoeren";

/** The factory JSON, as it is. */
export type RawItem = { kind: "Q" | "J" | "S" | "W"; stem: string; answer: string; why: string; text: number; options?: string[] };
export type RawText = { id?: string; title: string; body: string };
export type RawTeil = {
  head: string;
  texts: RawText[];
  items: RawItem[];
  ads: { id: string; text: string }[];
  opinions: { n: number; who: string; text: string }[];
  anweisung?: string;
  personen?: string;
  frage?: string;
  thema?: string;
};
export type RawModule = { module: ModuleKey; teile: RawTeil[] };
export type RawTest = { n: number; modules: Record<ModuleKey, RawModule> };
export type RawLevel = { name: string; tests: RawTest[]; pack_markdown: string };
export type RawContent = { product: string; version: string; date: string; source_files: Record<string, string>; levels: Record<Level, RawLevel> };

export const CONTENT = raw as unknown as RawContent;

/**
 * The official shape per level and module (items per Teil), from the RR-420 command, which takes it from
 * AlmiGoethe_Step1_SourceOfTruth_2026-11-28.md. A gate fails the build if any shipped test differs.
 */
export const SHAPES: Record<Level, Record<ModuleKey, number[]>> = {
  A1: { lesen: [5, 5, 5], hoeren: [6, 4, 5] },
  A2: { lesen: [5, 5, 5, 5], hoeren: [5, 5, 5, 5] },
  B1: { lesen: [6, 6, 7, 7, 4], hoeren: [10, 5, 7, 8] },
  B2: { lesen: [9, 6, 6, 6, 3], hoeren: [10, 6, 6, 8] },
  C1: { lesen: [8, 7, 8, 7], hoeren: [6, 9, 8, 7] },
  C2: { lesen: [10, 6, 6, 8], hoeren: [15, 5, 10] },
};

// ───────────────────────── the Modelltest payload (what a GoetheItem row holds) ─────────────────────────

/** MC = multiple choice (2, 3 or 4 options) · RF = richtig/falsch · JN = Ja/Nein · MATCH = a letter from the Teil's letter list */
export type MtKind = "MC" | "RF" | "JN" | "MATCH";
export type MtItem = {
  id: string; // "t2-3": Teil 2, item 3 (1-based) — stable
  kind: MtKind;
  stem: string;
  options?: { id: string; text: string }[];
  /** index into the Teil's texts, or -1 when the item belongs to the whole Teil */
  text: number;
  answer: string; // server-side only
  why: string; // server-side only, shown after submit
};
export type MtText = { id?: string; title: string; body: string; clip?: string; /** RR-482 pack mocks: the pack's own voices, line by line (server-side only) */ spoken?: { voice: string; text: string }[] };
export type MtTeil = {
  n: number;
  head: string;
  anweisung?: string;
  thema?: string;
  frage?: string;
  personen?: string;
  texts: MtText[];
  ads: { id: string; text: string }[];
  opinions: { n: number; who: string; text: string }[];
  /** the letters a MATCH answer may take in this Teil (with "x" = "no ad fits" only where the official shape has it) */
  letters: string[];
  items: MtItem[];
  /** RR-482 pack mocks (Hören): the spoken instruction of this Teil, and the reading time before the recording */
  intro?: { voice: string; text: string }[];
  readSeconds?: number;
};
import { MT_FORMAT, MT_TOPIC, isModelltest } from "./format";
export { MT_FORMAT, MT_TOPIC, isModelltest };
export type MtPayload = { format: typeof MT_FORMAT; level: Level; module: ModuleKey; test: number; teile: MtTeil[] };


const LETTERS = "abcdefghij".split("");
const range = (a: string, b: string) => LETTERS.slice(LETTERS.indexOf(a), LETTERS.indexOf(b) + 1);

/**
 * The letter list of a matching Teil, read from the Teil itself (never guessed):
 *   1. its ads / statements / sentences list (ads[].id), plus "x" for B1 Lesen Teil 3 (official: "Markieren Sie dann x");
 *   2. else its lettered texts (B2 Lesen T1, C1 Lesen T4, C2 Lesen T4: texts with id a–e);
 *   3. else the options the instruction names: "a) Kino · b) Training …", "a) Moderatorin, b) …", "(a)" … ;
 *   4. else a range the instruction names: "Abschnitte (a–d)".
 */
export function lettersOf(level: Level, module: ModuleKey, teilNo: number, t: RawTeil): string[] {
  const hasMatch = t.items.some((i) => i.kind === "S" || i.kind === "W");
  if (!hasMatch) return [];
  if (t.ads.length) {
    const ids = t.ads.map((a) => a.id);
    return level === "B1" && module === "lesen" && teilNo === 3 ? [...ids, "x"] : ids;
  }
  const lettered = t.texts.filter((x) => x.id && /^[a-j]$/.test(x.id)).map((x) => x.id!);
  if (lettered.length) return lettered;
  const a = t.anweisung ?? "";
  const named = [...a.matchAll(/(?:^|[\s(·,:])([a-j])\)/g)].map((m) => m[1]);
  const parens = [...a.matchAll(/\(([a-j])\)/g)].map((m) => m[1]);
  const listed = [...new Set([...named, ...parens])];
  if (listed.length >= 2) return listed.sort();
  const r = /\(([a-j])\s*[–-]\s*([a-j])\)/.exec(a) ?? /\b([a-j])\s*[–-]\s*([a-j])\b/.exec(a);
  if (r) return range(r[1], r[2]);
  return [];
}

function kindOf(i: RawItem): MtKind {
  if (i.kind === "S" || i.kind === "W") return "MATCH";
  if (i.kind === "J") return "JN";
  return i.options && i.options.length ? "MC" : "RF";
}

/** One shipped test module as the payload a GoetheItem row holds. Texts keep every word; nothing is reworded. */
export function buildModelltest(level: Level, module: ModuleKey, test: RawTest, clipOf?: (teil: number, text: number) => string | undefined): MtPayload {
  const m = test.modules[module];
  const teile: MtTeil[] = m.teile.map((t, ti) => {
    const n = ti + 1;
    const teil: MtTeil = {
      n,
      head: t.head,
      texts: t.texts.map((x, xi) => {
        const out: MtText = { title: x.title, body: x.body };
        if (x.id !== undefined) out.id = x.id;
        const clip = clipOf?.(n, xi);
        if (clip) out.clip = clip;
        return out;
      }),
      ads: t.ads,
      opinions: t.opinions,
      letters: lettersOf(level, module, n, t),
      items: t.items.map((i, ii) => {
        const it: MtItem = { id: `t${n}-${ii + 1}`, kind: kindOf(i), stem: i.stem, text: i.text, answer: i.answer, why: i.why };
        // the factory lists options in order a, b, c, d; the key is that letter
        if (i.options && i.options.length) it.options = i.options.map((text, k) => ({ id: LETTERS[k], text }));
        return it;
      }),
    };
    for (const k of ["anweisung", "thema", "frage", "personen"] as const) if (t[k] !== undefined) teil[k] = t[k];
    return teil;
  });
  return { format: MT_FORMAT, level, module, test: test.n, teile };
}

export const MODULE_DB: Record<ModuleKey, "LESEN" | "HOEREN"> = { lesen: "LESEN", hoeren: "HOEREN" };
export const MODULE_DE: Record<ModuleKey, string> = { lesen: "Lesen", hoeren: "Hören" };

/** stable row id, title and task type of a Modelltest row */
export const mtId = (level: Level, module: ModuleKey, n: number) => `rr420-${level.toLowerCase()}-t${n}-${module}`;
export const mtTitle = (level: Level, module: ModuleKey, n: number) => `${level} · Modelltest ${n} · ${MODULE_DE[module]}`;
/** A whole Modelltest has no single "task type"; the bank's enum has no such value and RR-420 changes no table. The row uses the
 *  module's DETAIL type and is told apart by topicTag "modelltest" (which also keeps it out of the random 3-item practice sets). */
export const mtTaskType = (module: ModuleKey) => (module === "lesen" ? "LESEN_DETAIL" : "HOEREN_DETAIL") as "LESEN_DETAIL" | "HOEREN_DETAIL";
/** the official time per module, in seconds, from the Source of Truth (Lesen) or its "about" time (Hören) */
export const MT_SECONDS: Record<Level, Record<ModuleKey, number>> = {
  A1: { lesen: 25 * 60, hoeren: 20 * 60 },
  A2: { lesen: 30 * 60, hoeren: 30 * 60 },
  B1: { lesen: 65 * 60, hoeren: 40 * 60 },
  B2: { lesen: 65 * 60, hoeren: 40 * 60 },
  C1: { lesen: 65 * 60, hoeren: 40 * 60 },
  C2: { lesen: 80 * 60, hoeren: 35 * 60 },
};

export type MtRef = { level: Level; module: ModuleKey; test: RawTest };
export function allModelltests(): MtRef[] {
  const out: MtRef[] = [];
  for (const level of RR420_LEVELS) for (const test of CONTENT.levels[level].tests) for (const module of ["lesen", "hoeren"] as ModuleKey[]) out.push({ level, module, test });
  return out;
}
