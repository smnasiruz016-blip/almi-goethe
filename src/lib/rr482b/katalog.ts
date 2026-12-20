/**
 * RR-482 round 2 · the Einbürgerungstest / "Leben in Deutschland" from the OFFICIAL BAMF catalogue (owner GREEN, 20 Dec 2026).
 *
 * Source: BAMF, "Gesamtfragenkatalog zum Test 'Leben in Deutschland' und zum 'Einbürgerungstest'", Stand 07.05.2025
 * (the PDF linked from bamf.de, md5 pinned below), 300 general questions (Teil I) + 10 per Land (Teil II) = 460.
 * The catalogue is a federal official work (EinbTestV Anlage 1) meant for learners: the question and answer texts are used exactly.
 * The PDF does not mark the correct answers. Every key was read from BAMF's own Online-Testcenter (the interactive catalogue,
 * https://oet.bamf.de/ords/oetut/f?p=514), which marks the right answer for each question; the method is in the content file.
 * The PDF's pictures are NEVER copied: picture questions are shown with original SVG drawings (src/components/rr482b/pictures.tsx);
 * a picture question without a faithful drawing is written INACTIVE and never served (PICTURE_HELD).
 *
 * The rows (ExamItem, exam EINBUERGERUNGSTEST, sections KATALOG / KATALOG_LAND) are written create-only by
 * scripts/rr482/apply-katalog.ts after the owner's "merged". The deploy seeder (scripts/seed/exam-append.ts) does not own them:
 * it neither inserts nor deactivates rows of these two sections (KATALOG_SECTIONS).
 *
 * Pure (no database).
 */
import raw from "@/content/rr482b/einbuergerung-katalog.json";
import { BUNDESLAENDER, BUNDESLAND_CODES, type BundeslandCode } from "@/lib/exams/civic-factbase";
import { PICTURE_DRAWN, pictureIdOf } from "./picture-ids";

import { KATALOG_SECTION, KATALOG_LAND_SECTION } from "./katalog-sections";
export { KATALOG_SECTION, KATALOG_LAND_SECTION, KATALOG_SECTIONS } from "./katalog-sections";
export const KATALOG_TOPIC = "bamf-katalog";
export const KATALOG_TASK = "EINB_KATALOG";
export const KATALOG_LEVEL = "civic";
export const KATALOG_PDF_MD5 = "10ad2abda490f8f615438beffebc3143";

/** the official test (specs §5, EinbTestV § 1): 30 general + 3 Land questions in 60 minutes; 17 to pass; 15 = the course certificate */
export const TEST_GENERAL = 30;
export const TEST_LAND = 3;
export const TEST_QUESTIONS = TEST_GENERAL + TEST_LAND;
export const TEST_MINUTES = 60;
export const PASS_NATURALISATION = 17;
export const PASS_COURSE = 15;

export type KatalogQ = { nr: number; stem: string; options: string[]; key: number | null; notes: string[]; pictureOptions: boolean; besch?: string };
export type Katalog = {
  title: string;
  stand: string;
  url: string;
  pdfMd5: string;
  keySource: { url: string; name: string; readOn: string; method: string };
  general: KatalogQ[];
  states: Record<string, KatalogQ[]>;
};
export const KATALOG = raw as unknown as Katalog;

const LETTERS = ["a", "b", "c", "d"] as const;
export const letterOf = (i: number) => LETTERS[i];

export const titleOf = (nr: number, land?: BundeslandCode) => (land ? `Katalog ${land} ${String(nr).padStart(2, "0")}` : `Katalog ${String(nr).padStart(3, "0")}`);
/** the number a learner sees: 1–300 general, 301–310 for the Land's ten (as in BAMF's Online-Testcenter) */
export const shownNr = (nr: number, land?: BundeslandCode) => (land ? 300 + nr : nr);

export type KatalogRow = {
  exam: "EINBUERGERUNGSTEST";
  level: string;
  section: string;
  taskType: string;
  difficulty: "CORE";
  title: string;
  prompt: string;
  payload: {
    source: "BAMF-Gesamtfragenkatalog";
    stand: string;
    nr: number;
    bundesland?: BundeslandCode;
    picture?: string;
    pictureOptions?: true;
    answer: string;
    questions: { id: "q1"; stem: string; options: { id: string; text: string }[]; answer: string }[];
  };
  guidanceNote: string;
  timeLimitSeconds: number;
  topicTag: string;
  active: boolean;
};

function rowOf(q: KatalogQ, land: BundeslandCode | undefined, cat: Katalog): KatalogRow {
  if (q.key === null || q.key < 0 || q.key > 3) throw new Error(`${titleOf(q.nr, land)}: no official key`);
  const pic = pictureIdOf(q, land);
  return {
    exam: "EINBUERGERUNGSTEST",
    level: KATALOG_LEVEL,
    section: land ? KATALOG_LAND_SECTION : KATALOG_SECTION,
    taskType: KATALOG_TASK,
    difficulty: "CORE",
    title: titleOf(q.nr, land),
    prompt: "Bitte kreuzen Sie an. Es gibt nur eine richtige Antwort.",
    payload: {
      source: "BAMF-Gesamtfragenkatalog",
      stand: cat.stand,
      nr: q.nr,
      ...(land ? { bundesland: land } : {}),
      ...(pic ? { picture: pic } : {}),
      ...(q.pictureOptions ? { pictureOptions: true as const } : {}),
      answer: q.options[q.key],
      questions: [{ id: "q1", stem: q.stem, options: q.options.map((text, i) => ({ id: LETTERS[i], text })), answer: LETTERS[q.key] }],
    },
    guidanceNote: `Quelle: BAMF, Gesamtfragenkatalog, Stand ${cat.stand}, ${land ? `Teil II (${BUNDESLAENDER[land].name}), ` : "Teil I, "}Aufgabe ${q.nr}.`,
    timeLimitSeconds: 0,
    topicTag: KATALOG_TOPIC,
    active: !pic || PICTURE_DRAWN.has(pic),
  };
}

/** every catalogue row: 300 general, then 10 per Land in BUNDESLAND_CODES order */
export function katalogRowsFrom(cat: Katalog): KatalogRow[] {
  const out = cat.general.map((q) => rowOf(q, undefined, cat));
  for (const code of BUNDESLAND_CODES) for (const q of cat.states[code] ?? []) out.push(rowOf(q, code, cat));
  return out;
}
export const katalogRows = (): KatalogRow[] => katalogRowsFrom(KATALOG);

/** the picture questions that are NOT served because no faithful original drawing exists yet */
export function pictureHeld(): { title: string; picture: string }[] {
  return katalogRows().filter((r) => !r.active && r.payload.picture).map((r) => ({ title: r.title, picture: r.payload.picture! }));
}
