// RR-482 round 2 · the learner's copy of a catalogue row: the question, its picture, the answers, and NEVER the key (pure).
import { KATALOG_LAND_SECTION } from "./katalog-sections";
import { pictureFor, type PictureSet } from "./pictures";

export type Payload = { nr: number; bundesland?: string; picture?: string; pictureOptions?: true; answer: string; questions: { id: string; stem: string; options: { id: string; text: string }[]; answer: string }[] };
export type Row = { title: string; section: string; payload: Payload };

/** what the learner's page gets: never the key */
export type ClientQ = { title: string; shown: number; stem: string; options: { id: string; text: string }[]; picture: PictureSet | null; pictureOptions: boolean; land: boolean };

export function toClient(r: Row): ClientQ {
  const q = r.payload.questions[0];
  const land = r.section === KATALOG_LAND_SECTION;
  return {
    title: r.title,
    shown: land ? 300 + r.payload.nr : r.payload.nr,
    stem: q.stem,
    options: q.options.map((o) => ({ id: o.id, text: o.text })),
    picture: r.payload.picture ? pictureFor(r.payload.picture) : null,
    pictureOptions: !!r.payload.pictureOptions,
    land,
  };
}

