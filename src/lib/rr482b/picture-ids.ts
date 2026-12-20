/**
 * RR-482 round 2 · which catalogue questions need a picture, and which pictures have an original drawing.
 * The PDF's images are never copied; each id below is drawn in src/components/rr482b/pictures.tsx.
 *
 *   general 21 / 209  four emblems, numbered 1–4: Bundesadler · Christusmonogramm · Bundeswehr-Kreuz · DDR-Staatswappen
 *   general 55        a photo of a building (the Reichstag building, seat of the Bundestag)
 *   general 130       four ballot papers (Bundestagswahl), numbered 1–4
 *   general 226       four flags, numbered 1–4: USA · Europäische Union · Vereinte Nationen · an emblem flag (distractor)
 *   Land Aufgabe 1    four Land coats of arms, numbered 1–4 (COAT_OPTIONS, read from the PDF's picture order)
 *   Land Aufgabe 8    a map of Germany with four Länder numbered 1–4 (needs the real state borders: HELD, see PICTURE_DRAWN)
 */
import type { BundeslandCode } from "@/lib/exams/civic-factbase";

/** the Land coats shown as options 1–4 in each Land's Aufgabe 1, in the PDF's order */
export const COAT_OPTIONS: Record<BundeslandCode, [BundeslandCode, BundeslandCode, BundeslandCode, BundeslandCode]> = {
  BW: ["BW", "TH", "ST", "HH"],
  BY: ["BW", "BY", "ST", "MV"],
  BE: ["HH", "HB", "HE", "BE"],
  BB: ["BB", "RP", "SL", "BW"],
  HB: ["SH", "BW", "HB", "BY"],
  HH: ["NI", "HH", "NW", "ST"],
  HE: ["HE", "BE", "SH", "SN"],
  MV: ["TH", "BB", "MV", "NI"],
  NI: ["BY", "SH", "NI", "SN"],
  NW: ["HB", "NW", "ST", "BW"],
  RP: ["RP", "HH", "TH", "SH"],
  SL: ["RP", "HE", "MV", "SL"],
  SN: ["BY", "BE", "NI", "SN"],
  ST: ["BY", "HH", "RP", "ST"],
  SH: ["SL", "BE", "SH", "TH"],
  TH: ["BW", "MV", "SN", "TH"],
};

/** the ids that have an original drawing. A picture question whose id is not here is written INACTIVE (never served). */
export const PICTURE_DRAWN: ReadonlySet<string> = new Set<string>([
  "emblems-bund",
  "bundestag",
  "stimmzettel",
  "flaggen",
  ...(Object.keys(COAT_OPTIONS) as BundeslandCode[]).map((c) => `wappen-${c}`),
]);

type Q = { nr: number; stem: string; pictureOptions: boolean };
/** the picture a question needs (undefined = a text question) */
export function pictureIdOf(q: Q, land?: BundeslandCode): string | undefined {
  if (!land) {
    if (q.nr === 21 || q.nr === 209) return "emblems-bund";
    if (q.nr === 55) return "bundestag";
    if (q.nr === 130) return "stimmzettel";
    if (q.nr === 226) return "flaggen";
    return undefined;
  }
  if (q.nr === 1) return `wappen-${land}`;
  if (q.nr === 8) return `karte-${land}`;
  return undefined;
}
