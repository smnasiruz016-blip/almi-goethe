// RR-482 round 3 · draws the 16 Aufgabe 8 maps ("Welches Bundesland ist …?") from Natural Earth admin-1 (public domain).
//   npx tsx scripts/rr482c/make-maps.mts <path to ne_10m_admin_1_states_provinces.geojson>
// Writes (all generated, never edited by hand):
//   public/einbuergerung/karten/karte-XX.svg   one static map per Land (the four Länder of MAP_OPTIONS filled and numbered 1–4)
//   src/content/rr482c/karten.json             the same 16 SVG strings (what the question page shows inline) + the source record
//   src/content/rr482c/de-laender.json         each Land's drawn path (the key check finds the Land a number points at from this)
// Source and licence: src/content/rr482c/NATURAL_EARTH_SOURCE.txt ("Made with Natural Earth, public domain").
// The served SVG names no Land (no text, no data attribute): the learner must read the map, as in the official test.
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { BUNDESLAND_CODES, type BundeslandCode } from "../../src/lib/exams/civic-factbase";
import { MAP_OPTIONS } from "../../src/lib/rr482b/picture-ids";

const ROOT = join(import.meta.dirname, "..", "..");
const SRC = process.argv[2];
if (!SRC) { console.log("usage: make-maps.mts <ne_10m_admin_1_states_provinces.geojson>"); process.exit(2); }

type Ring = [number, number][];
type Feature = { properties: Record<string, unknown>; geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] } };
const geo = JSON.parse(readFileSync(SRC, "utf8")) as { features: Feature[] };
const de = geo.features.filter((f) => f.properties.adm0_a3 === "DEU");
if (de.length !== 16) throw new Error(`Natural Earth gives ${de.length} German admin-1 features, expected 16`);

// ── projection: equirectangular around Germany's centre (x scaled by cos φ0), fitted into the drawing box ──
const LON0 = 10.45, LAT0 = 51.16, K = Math.cos((LAT0 * Math.PI) / 180);
const W = 440, H = 400, MAP_H = 380, MAP_TOP = 10;
const polysOf = (f: Feature): Ring[][] => (f.geometry.type === "Polygon" ? [f.geometry.coordinates as Ring[]] : (f.geometry.coordinates as Ring[][]));
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (const f of de) for (const p of polysOf(f)) for (const r of p) for (const [lon, lat] of r) {
  const x = (lon - LON0) * K, y = -(lat - LAT0);
  minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
}
const S = MAP_H / (maxY - minY);
const OX = (W - (maxX - minX) * S) / 2;
const proj = ([lon, lat]: number[]): [number, number] => [OX + ((lon - LON0) * K - minX) * S, MAP_TOP + (-(lat - LAT0) - minY) * S];

// ── simplification (Douglas–Peucker, 0.3 px) ──
function dp(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  let best = -1, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    const d = L === 0 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / L;
    if (d > best) { best = d; at = i; }
  }
  if (best <= tol) return [pts[0], pts[pts.length - 1]];
  return [...dp(pts.slice(0, at + 1), tol).slice(0, -1), ...dp(pts.slice(at), tol)];
}
const area = (r: [number, number][]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };
const CITY: ReadonlySet<string> = new Set(["BE", "HB", "HH"]);
const r1 = (n: number) => Math.round(n * 10) / 10;

type Land = { code: BundeslandCode; name: string; rings: [number, number][][] };
const lands = new Map<BundeslandCode, Land>();
for (const f of de) {
  const iso = String(f.properties.iso_3166_2 ?? "");
  const code = iso.replace(/^DE-/, "") as BundeslandCode;
  if (!(BUNDESLAND_CODES as readonly string[]).includes(code)) throw new Error(`unknown Natural Earth code ${iso}`);
  const rings: [number, number][][] = [];
  for (const p of polysOf(f)) for (const r of p) {
    const pr = r.map(proj);
    const s = dp(pr, CITY.has(code) ? 0.15 : 0.3).map(([x, y]) => [r1(x), r1(y)] as [number, number]);
    if (s.length >= 4 && area(s) >= (CITY.has(code) ? 0.2 : 1.5)) rings.push(s);
  }
  lands.set(code, { code, name: String(f.properties.name ?? ""), rings });
}
if (lands.size !== 16) throw new Error(`${lands.size} Länder drawn`);
const dOf = (l: Land) => l.rings.map((r) => `M${r.map(([x, y]) => `${x} ${y}`).join("L")}Z`).join("");

// ── point in a Land (even-odd over all its rings) and an inner anchor for the number's arrow ──
export const inRings = (x: number, y: number, rings: [number, number][][]) => {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const distToEdges = (x: number, y: number, rings: [number, number][][]) => {
  let m = Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
    m = Math.min(m, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return m;
};
// the order the Länder are drawn: the three city states last, so they lie on top of the Länder around them
const ORDER: BundeslandCode[] = [...BUNDESLAND_CODES.filter((c) => !CITY.has(c)), "BE", "HH", "HB"];
function anchorOf(code: BundeslandCode): [number, number] {
  const own = lands.get(code)!.rings;
  const above = ORDER.slice(ORDER.indexOf(code) + 1).map((c) => lands.get(c)!.rings);
  const xs = own.flat().map((p) => p[0]), ys = own.flat().map((p) => p[1]);
  const step = CITY.has(code) ? 0.25 : 1;
  let best: [number, number] = [0, 0], bd = -1;
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) for (let y = Math.min(...ys); y <= Math.max(...ys); y += step) {
    if (!inRings(x, y, own) || above.some((r) => inRings(x, y, r))) continue;
    const d = distToEdges(x, y, own);
    if (d > bd) { bd = d; best = [x, y]; }
  }
  if (bd < 0) throw new Error(`no inner point for ${code}`);
  return [r1(best[0]), r1(best[1])];
}
const ANCHOR = new Map(BUNDESLAND_CODES.map((c) => [c, anchorOf(c)]));

// ── one map: all 16 Länder, the four of MAP_OPTIONS filled and numbered (1, 2 on the left; 3, 4 on the right) ──
const BLUE = "#8fd0ec", RED = "#d24f37", R = 13;
export const MAP_LICENCE = "Made with Natural Earth, public domain";
function mapSvg(code: BundeslandCode): string {
  const opts = MAP_OPTIONS[code];
  const hi = new Set(opts);
  const paths = ORDER.map((c) => `<path fill="${hi.has(c) ? RED : BLUE}" d="${dOf(lands.get(c)!)}"/>`).join("");
  // label rows: each side's two numbers sit at their Land's height (kept in the order of their Länder, so the two arrows of a side
  // never cross), at least 2.4 R apart and inside the box. Numbers 1, 2 are on the left and 3, 4 on the right, as in the PDF.
  const side = (i: number) => (i < 2 ? "L" : "R");
  const ys = opts.map((c) => ANCHOR.get(c)![1]);
  for (const s of ["L", "R"]) {
    const idx = [0, 1, 2, 3].filter((i) => side(i) === s).sort((a, b) => ys[a] - ys[b]);
    for (let k = 1; k < idx.length; k++) if (ys[idx[k]] - ys[idx[k - 1]] < 2.4 * R) ys[idx[k]] = ys[idx[k - 1]] + 2.4 * R;
    for (const i of idx) ys[i] = Math.max(R + 4, Math.min(H - R - 4, ys[i]));
  }
  const labels = opts.map((c, i) => {
    const [ax, ay] = ANCHOR.get(c)!;
    const cx = side(i) === "L" ? R + 6 : W - R - 6, cy = r1(ys[i]);
    const sx = side(i) === "L" ? cx + R : cx - R;
    const ang = Math.atan2(ay - cy, ax - sx), hx = r1(ax - 7 * Math.cos(ang)), hy = r1(ay - 7 * Math.sin(ang));
    const w1 = [r1(hx + 3 * Math.sin(ang)), r1(hy - 3 * Math.cos(ang))], w2 = [r1(hx - 3 * Math.sin(ang)), r1(hy + 3 * Math.cos(ang))];
    return `<g class="nr"><line x1="${sx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke="#111" stroke-width="1.2"/>` +
      `<path d="M${ax} ${ay}L${w1[0]} ${w1[1]}L${w2[0]} ${w2[1]}Z" fill="#111"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff" stroke="#111" stroke-width="1.2"/>` +
      `<text x="${cx}" y="${r1(cy + 5)}" text-anchor="middle" font-family="sans-serif" font-size="15">${i + 1}</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Karte von Deutschland mit vier nummerierten Bundesländern">` +
    `<desc>${MAP_LICENCE}</desc><g stroke="#fff" stroke-width=".8" stroke-linejoin="round" fill-rule="evenodd">${paths}</g>${labels}</svg>`;
}

const out: Record<string, string> = {};
mkdirSync(join(ROOT, "public", "einbuergerung", "karten"), { recursive: true });
for (const c of BUNDESLAND_CODES) {
  out[c] = mapSvg(c);
  writeFileSync(join(ROOT, "public", "einbuergerung", "karten", `karte-${c}.svg`), out[c]);
}
const srcBytes = statSync(SRC).size;
const srcSha = createHash("sha256").update(readFileSync(SRC)).digest("hex");
const source = {
  licence: MAP_LICENCE,
  dataset: "Natural Earth 1:10m Cultural Vectors · Admin 1 – States, Provinces (ne_10m_admin_1_states_provinces), version 5.x",
  url: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
  bytes: srcBytes,
  sha256: srcSha,
  features: "the 16 features with adm0_a3 = DEU, matched by iso_3166_2 (DE-BW … DE-TH)",
  drawing: "equirectangular around 10.45° E / 51.16° N (x scaled by cos 51.16°), Douglas–Peucker 0.3 px (city states 0.15 px)",
};
mkdirSync(join(ROOT, "src", "content", "rr482c"), { recursive: true });
writeFileSync(join(ROOT, "src", "content", "rr482c", "karten.json"), JSON.stringify({ source, maps: out }, null, 1) + "\n");
writeFileSync(join(ROOT, "src", "content", "rr482c", "de-laender.json"), JSON.stringify({ source: MAP_LICENCE, order: ORDER, laender: Object.fromEntries(ORDER.map((c) => [c, { name: lands.get(c)!.name, d: dOf(lands.get(c)!) }])) }, null, 1) + "\n");
const sizes = Object.values(out).map((s) => s.length);
console.log(`maps: ${Object.keys(out).length} · ${Math.min(...sizes)}–${Math.max(...sizes)} bytes each · source ${srcBytes} bytes, sha256 ${srcSha}`);
