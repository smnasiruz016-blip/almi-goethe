/**
 * RR-482 round 2 · which catalogue questions need a picture, and which pictures have an original drawing.
 * The PDF's images are never copied; each id below is drawn in src/components/rr482b/pictures.tsx.
 *
 *   general 21 / 209  four emblems, numbered 1–4: Bundesadler · Christusmonogramm · Bundeswehr-Kreuz · DDR-Staatswappen
 *   general 55        a photo of a building (the Reichstag building, seat of the Bundestag)
 *   general 130       four ballot papers (Bundestagswahl), numbered 1–4
 *   general 226       four flags, numbered 1–4: USA · Europäische Union · Vereinte Nationen · an emblem flag (distractor)
 *   Land Aufgabe 1    four Land coats of arms, numbered 1–4 (COAT_OPTIONS, read from the PDF's picture order)
 *   Land Aufgabe 8    a map of Germany with four Länder numbered 1–4 (drawn from Natural Earth, public domain: MAP_OPTIONS, round 3)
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

/**
 * RR-482 round 3 · the four Länder numbered 1–4 on each Land's Aufgabe 8 map ("Welches Bundesland ist …?"), in the PDF's numbering
 * (read from the map picture on the PDF page of each Land's Aufgabe 8, as COAT_OPTIONS was). The map itself is an ORIGINAL drawing
 * generated from Natural Earth (public domain) by scripts/rr482c/make-maps.mts; no image from the PDF is used.
 * scripts/rr482c/map-keycheck.test.mts proves, from the drawn geometry, that the keyed number points at the asked Land.
 */
export const MAP_OPTIONS: Record<BundeslandCode, [BundeslandCode, BundeslandCode, BundeslandCode, BundeslandCode]> = {
  BW: ["RP", "BW", "HE", "BY"],
  BY: ["HE", "BW", "TH", "BY"],
  BE: ["HB", "SL", "HH", "BE"],
  BB: ["NI", "ST", "MV", "BB"],
  HB: ["HB", "SL", "HH", "BE"],
  HH: ["HB", "SL", "HH", "BE"],
  HE: ["NW", "RP", "HE", "TH"],
  MV: ["SH", "ST", "MV", "BB"],
  NI: ["NI", "TH", "ST", "SN"],
  NW: ["NI", "RP", "NW", "HE"],
  RP: ["RP", "BW", "HE", "BY"],
  SL: ["HB", "SL", "HH", "BE"],
  SN: ["NI", "TH", "ST", "SN"],
  ST: ["NI", "TH", "ST", "SN"],
  SH: ["SH", "NI", "MV", "BB"],
  TH: ["NI", "TH", "ST", "SN"],
};

/** the ids that have an original drawing. A picture question whose id is not here is written INACTIVE (never served). */
export const PICTURE_DRAWN: ReadonlySet<string> = new Set<string>([
  "emblems-bund",
  "bundestag",
  "stimmzettel",
  "flaggen",
  ...(Object.keys(COAT_OPTIONS) as BundeslandCode[]).map((c) => `wappen-${c}`),
  // RR-482 round 3: the 16 Aufgabe 8 maps, drawn from Natural Earth (owner GREEN, 20 Dec evening)
  ...(Object.keys(MAP_OPTIONS) as BundeslandCode[]).map((c) => `karte-${c}`),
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
