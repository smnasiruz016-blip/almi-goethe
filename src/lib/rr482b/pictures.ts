/**
 * RR-482 round 2 · ORIGINAL drawings for the catalogue's picture questions (no image from the BAMF PDF is used; these are simplified
 * drawings made in code, true to what each question asks the learner to recognise: the charges, colours and layout of a coat of arms,
 * the colours and emblem of a flag, the number of crosses on a ballot paper, the shape of a building).
 *
 * Each drawing is a self-contained SVG string (constants only, no user data), rendered by src/components/rr482b/KatalogPicture.tsx.
 */
import type { BundeslandCode } from "@/lib/exams/civic-factbase";
import { COAT_OPTIONS, MAP_OPTIONS } from "./picture-ids";
// RR-482 round 3: the 16 Aufgabe 8 maps, generated from Natural Earth (public domain) by scripts/rr482c/make-maps.mts
import karten from "@/content/rr482c/karten.json";

// ───────────────────────── shared pieces ─────────────────────────
const SHIELD = "M6 8 H94 V62 C94 92 72 108 50 116 C28 108 6 92 6 62 Z";
const svg = (w: number, h: number, body: string, label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
let uid = 0;
const id = (p: string) => `${p}${++uid}`;
/** a shield with a clip, filled by `inner` (drawn in the 100 × 120 box) */
function shield(inner: string, crown = "", label = "Wappen") {
  const c = id("s");
  return svg(100, 130, `<defs><clipPath id="${c}"><path d="${SHIELD}" transform="translate(0 10)"/></clipPath></defs>${crown}<g clip-path="url(#${c})"><g transform="translate(0 10)">${inner}</g></g><path d="${SHIELD}" transform="translate(0 10)" fill="none" stroke="#222" stroke-width="2"/>`, label);
}
const crownGold = (y = 0, w = 70) => {
  const x = 50 - w / 2;
  const pts = [0, 0.25, 0.5, 0.75, 1].map((f) => x + f * w);
  const spikes = pts.map((px) => `<circle cx="${px}" cy="${y + 2}" r="2.6" fill="#f2c200" stroke="#7a5a00" stroke-width=".6"/>`).join("");
  return `<path d="M${x} ${y + 14} L${x} ${y + 4} L${x + w * 0.125} ${y + 9} L${x + w * 0.25} ${y + 3} L${x + w * 0.375} ${y + 9} L${x + w * 0.5} ${y + 2} L${x + w * 0.625} ${y + 9} L${x + w * 0.75} ${y + 3} L${x + w * 0.875} ${y + 9} L${x + w} ${y + 4} L${x + w} ${y + 14} Z" fill="#f2c200" stroke="#7a5a00" stroke-width=".8"/>${spikes}`;
};

/** a lion rampant facing left (heraldic: on the hind legs, forepaws raised), in a 40 × 50 box; fill may be a pattern url */
const lionRampant = (fill: string, stroke = "#222", claws = "#c00") => {
  const mane = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const r = i % 2 ? 6.2 : 9; return `${(15 + r * Math.cos(a)).toFixed(1)},${(12 + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
  const limb = (d: string) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="6.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${fill}" stroke-width="4.6" stroke-linecap="round"/>`;
  return `<g stroke-linejoin="round">` +
    `<path d="M30 40 C38 38 40 30 37 22 C36 18 38 14 41 13" fill="none" stroke="${stroke}" stroke-width="2.4"/><path d="M39 11 l4 -1 l-1 4 z" fill="${stroke}"/>` +
    limb("M22 36 L18 47 L13 48") + limb("M27 37 L31 46 L27 49") +
    `<path d="M17 15 C22 18 30 24 30 32 C30 40 24 42 19 40 C15 37 15 30 16 24 Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
    limb("M18 21 L9 18 L5 13") + limb("M19 27 L10 28 L5 25") +
    `<polygon points="${mane}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
    `<path d="M10 9 C7 10 5 12 6 14 L10 15 C11 17 14 17 15 15 L14 10 Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
    `<circle cx="11" cy="11" r="1.1" fill="${stroke}"/><path d="M6 14 L2 15" stroke="${claws}" stroke-width="1.6"/>` +
    `<path d="M4 12 l-2 -2 M4 12 l-3 0 M4 24 l-3 -1 M4 24 l-2 2" stroke="${claws}" stroke-width="1.1"/>` +
    `</g>`;
};
/** a lion passant (walking, facing left, head turned to the viewer as in Baden-Württemberg / Schleswig-Holstein), in a 60 × 24 box */
const lionPassant = (fill: string, stroke = "#222", tongue = "#c00") => {
  const leg = (x: number, y = 13) => `<path d="M${x} ${y} L${x - 1} 22 L${x - 4} 23" fill="none" stroke="${fill}" stroke-width="3.6" stroke-linecap="round"/>`;
  const mane = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const r = i % 2 ? 5 : 7.4; return `${(9 + r * Math.cos(a)).toFixed(1)},${(9 + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
  return `<g>` +
    `<path d="M46 10 C52 9 54 4 52 1 C56 3 57 8 55 11 C53 14 49 14 46 13" fill="${fill}"/><circle cx="52" cy="1.5" r="2.4" fill="${fill}"/>` +
    `<ellipse cx="29" cy="11.5" rx="19" ry="6" fill="${fill}"/>` + leg(16) + leg(23) + leg(37) + leg(44) +
    `<polygon points="${mane}" fill="${fill}"/><circle cx="9" cy="9" r="4.6" fill="${fill}" stroke="${stroke === fill ? "#555" : stroke}" stroke-width=".5"/>` +
    `<circle cx="7.5" cy="8" r=".9" fill="#fff"/><circle cx="10.5" cy="8" r=".9" fill="#fff"/><path d="M8 11.5 h2" stroke="${tongue}" stroke-width="1.2"/>` +
    `</g>`;
};
/** a heraldic eagle displayed (wings spread), in a 60 × 60 box */
const eagle = (fill: string, beak = "#c00", stroke = "#222") => {
  const wing = (dir: 1 | -1) => {
    const x0 = 30 + dir * 6;
    let d = `M${x0} 18`;
    const feathers = [[22, 6], [25, 12], [27, 19], [27, 26], [25, 33]];
    for (const [dx, dy] of feathers) d += ` L${30 + dir * dx} ${dy} L${30 + dir * (dx - 4)} ${dy + 4}`;
    d += ` L${x0} 34 Z`;
    return `<path d="${d}" fill="${fill}"/>`;
  };
  return `<g stroke="${stroke}" stroke-width=".8" stroke-linejoin="round">${wing(-1)}${wing(1)}` +
    `<path d="M24 16 C24 10 36 10 36 16 L37 36 C37 42 23 42 23 36 Z" fill="${fill}"/>` +
    `<circle cx="27" cy="10" r="5" fill="${fill}"/><path d="M22 10 L17 12 L22 13 Z" fill="${beak}"/>` +
    `<path d="M24 41 L20 52 L26 46 L30 55 L34 46 L40 52 L36 41 Z" fill="${fill}"/>` +
    `<path d="M25 38 L18 44 L16 42 M18 44 L15 46 M35 38 L42 44 L44 42 M42 44 L45 46" stroke="${beak}" stroke-width="1.6" fill="none"/>` +
    `</g>`;
};
/** a bear walking upright, facing left, in a 36 × 50 box */
const bearUpright = (fill = "#111", tongue = "#c00") =>
  `<g stroke="#111" stroke-width=".6"><path d="M12 4 C8 3 6 5 6 7 L3 9 L5 12 C6 14 9 14 11 14 L9 17 L4 19 L6 22 L11 20 C10 26 11 32 13 36 L10 47 L16 47 L18 39 L23 39 L25 47 L31 47 L28 36 C31 30 30 22 26 16 L30 18 L33 16 L29 12 L24 11 C20 7 17 4 12 4 Z" fill="${fill}"/>` +
  `<circle cx="14" cy="3" r="2.2" fill="${fill}"/><path d="M3 10 L1 11" stroke="${tongue}" stroke-width="1.4"/><circle cx="9" cy="7" r=".8" fill="#fff" stroke="none"/></g>`;
/** a bear walking on four legs, facing left, in a 50 × 26 box */
const bearWalking = (fill = "#111") =>
  `<g stroke="#111" stroke-width=".6"><path d="M7 6 C3 6 1 9 1 11 L4 13 C6 15 9 15 11 14 C17 18 26 18 36 15 C42 15 46 12 46 8 C44 3 38 1 30 2 C22 3 16 5 12 4 C11 3 9 3 8 4 Z" fill="${fill}"/>` +
  `<path d="M12 14 L11 24 L16 24 L17 16 Z M20 16 L20 24 L25 24 L25 17 Z M33 15 L33 24 L38 24 L38 15 Z M41 13 L43 24 L48 24 L45 11 Z" fill="${fill}"/><circle cx="8" cy="3.5" r="1.8" fill="${fill}"/></g>`;
/** a horse rearing (springing), facing right, in a 50 × 56 box */
const horseRearing = (fill = "#fff", stroke = "#333") => {
  const limb = (d: string, w = 4.2) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w + 1.6}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g stroke-linejoin="round">` +
    `<path d="M14 36 C6 38 3 46 4 54 C8 48 10 44 16 41" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
    limb("M17 38 L12 46 L14 54") + limb("M21 40 L22 48 L18 54") +
    `<path d="M14 34 C14 26 22 20 30 18 C34 17 36 20 34 26 C32 34 24 42 17 41 Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
    limb("M30 22 L38 20 L40 27") + limb("M31 26 L39 28 L41 34") +
    `<path d="M28 19 C29 12 31 7 35 4 L43 8 C45 10 47 13 46 15 L43 16 L38 13 C37 17 35 20 33 22 Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
    `<path d="M35 4 L34 0 L37 3 M33 5 C29 8 27 13 27 18" fill="none" stroke="${stroke}" stroke-width="1"/><circle cx="40" cy="8" r=".9" fill="${stroke}"/>` +
    `</g>`;
};
const bars = (n: number, a: string, b: string, x = 0, y = 0, w = 100, h = 120) =>
  Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + (i * h) / n}" width="${w}" height="${h / n + 0.3}" fill="${i % 2 ? b : a}"/>`).join("");
/** the green rue crown ("Rautenkranz") of Saxony, a diagonal band from top-left to bottom-right */
const crancelin = (x1: number, y1: number, x2: number, y2: number, w = 12) => {
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const len = Math.hypot(x2 - x1, y2 - y1);
  let leaves = "";
  for (let t = 6; t < len - 2; t += 9) leaves += `<circle cx="${t}" cy="${-w / 2 - 1.5}" r="2.6" fill="#2f8f2f" stroke="#1b5e1b" stroke-width=".5"/>`;
  return `<g transform="translate(${x1} ${y1}) rotate(${ang})"><rect x="0" y="${-w / 2}" width="${len}" height="${w}" fill="#3aa13a" stroke="#1b5e1b" stroke-width=".8"/>${leaves}<path d="M0 0 H${len}" stroke="#bfe3a8" stroke-width="1" stroke-dasharray="3 3"/></g>`;
};
const striped = (pid: string, a = "#d40000", b = "#fff") =>
  `<pattern id="${pid}" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="3" fill="${a}"/><rect y="3" width="6" height="3" fill="${b}"/></pattern>`;
const star = (cx: number, cy: number, r: number, fill = "#fff") => {
  const p = Array.from({ length: 10 }, (_, i) => { const a = (Math.PI / 5) * i - Math.PI / 2; const rr = i % 2 ? r * 0.42 : r; return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`; }).join(" ");
  return `<polygon points="${p}" fill="${fill}"/>`;
};

// ───────────────────────── the 16 Land coats ─────────────────────────
const LAND_NAME: Record<BundeslandCode, string> = { BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen", MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland", SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen" };

function coat(code: BundeslandCode): string {
  const L = "Wappen";
  switch (code) {
    case "BW": // gold, three black lions passant, a crown above
      return shield(`<rect width="100" height="120" fill="#f5c400"/>` + [14, 44, 74].map((y) => `<g transform="translate(20 ${y})">${lionPassant("#111", "#111")}</g>`).join(""), crownGold(0, 76), L);
    case "BY": { // white and blue lozenges (Rauten), a crown above
      const p = id("r");
      return shield(`<defs><pattern id="${p}" width="20" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><rect width="20" height="24" fill="#fff"/><path d="M10 0 L20 12 L10 24 L0 12 Z" fill="#1e88e5"/></pattern></defs><rect width="100" height="120" fill="url(#${p})"/>`, crownGold(0, 76), L);
    }
    case "BE": // white, black bear rampant, a gold crown above
      return shield(`<rect width="100" height="120" fill="#fff"/><g transform="translate(24 18) scale(1.45)">${bearUpright()}</g>`, crownGold(0, 66), L);
    case "BB": // white, red eagle
      return shield(`<rect width="100" height="120" fill="#fff"/><g transform="translate(14 12) scale(1.2)">${eagle("#d40000", "#f2c200")}</g>`, "", L);
    case "HB": // red, silver key (diagonal), a crown above
      return shield(`<rect width="100" height="120" fill="#d40000"/><g transform="rotate(-40 50 60)"><rect x="47" y="30" width="6" height="64" fill="#eee" stroke="#555" stroke-width=".8"/><circle cx="50" cy="26" r="11" fill="none" stroke="#eee" stroke-width="6"/><circle cx="50" cy="26" r="11" fill="none" stroke="#555" stroke-width=".8"/><path d="M53 74 H66 V80 H60 V86 H66 V92 H53 Z" fill="#eee" stroke="#555" stroke-width=".8"/></g>`, crownGold(0, 66), L);
    case "HH": // red, white castle with three towers, a cross on the middle tower
      return shield(`<rect width="100" height="120" fill="#d40000"/><g fill="#fff" stroke="#333" stroke-width="1"><rect x="18" y="46" width="64" height="56"/><rect x="18" y="26" width="16" height="22"/><rect x="66" y="26" width="16" height="22"/><rect x="40" y="22" width="20" height="26"/><path d="M40 22 Q50 10 60 22 Z"/><path d="M18 26 h4 v-4 h4 v4 h4 v-4 h4 v4 M66 26 h4 v-4 h4 v4 h4 v-4 h4 v4" fill="none"/><path d="M40 102 V82 Q50 70 60 82 V102 Z" fill="#fff"/></g><path d="M50 2 V12 M46 6 H54" stroke="#fff" stroke-width="2"/>${star(24, 12, 5)}${star(76, 12, 5)}`, "", L);
    case "HE": { // blue, lion rampant striped red and white, crowned
      const p = id("h");
      return shield(`<defs>${striped(p)}</defs><rect width="100" height="120" fill="#0d47a1"/><g transform="translate(18 14) scale(1.6)">${lionRampant(`url(#${p})`, "#222", "#f2c200")}</g>`, crownGold(0, 66), L);
    }
    case "MV": // split: gold with a black bull's head (crowned) | white with a red griffin
      return shield(`<rect width="50" height="120" fill="#f5c400"/><rect x="50" width="50" height="120" fill="#fff"/>` +
        `<g transform="translate(8 34)" stroke="#111" stroke-width=".8"><path d="M6 8 C2 2 4 0 8 4 C10 2 24 2 26 4 C30 0 32 2 28 8 L26 22 C26 30 8 30 8 22 Z" fill="#111"/><circle cx="17" cy="28" r="3.4" fill="none" stroke="#bbb" stroke-width="1.6"/><path d="M12 22 h10" stroke="#d40000" stroke-width="2"/><path d="M8 4 L10 -4 L14 1 L17 -6 L20 1 L24 -4 L26 4 Z" fill="#f2c200"/><circle cx="13" cy="13" r="1.4" fill="#fff" stroke="none"/><circle cx="21" cy="13" r="1.4" fill="#fff" stroke="none"/></g>` +
        `<g transform="translate(54 30) scale(1.05)">${lionRampant("#d40000", "#7a0000", "#7a0000")}<path d="M22 14 L34 2 L30 12 L38 6 L33 16 Z" fill="#d40000" stroke="#7a0000" stroke-width=".8"/><path d="M7 14 L3 12 L7 11" fill="#f2c200" stroke="#7a0000" stroke-width=".6"/></g>`, "", L);
    case "NI": // red, white horse rearing
      return shield(`<rect width="100" height="120" fill="#d40000"/><g transform="translate(20 22) scale(1.25)">${horseRearing()}</g>`, "", L);
    case "NW": // left: green with a white wavy band; right: red with a white horse; bottom: white with a red rose
      return shield(`<rect width="50" height="80" fill="#2e7d32"/><rect x="50" width="50" height="80" fill="#d40000"/><rect y="80" width="100" height="40" fill="#fff"/>` +
        `<path d="M14 0 C30 20 8 40 26 60 C34 70 30 76 32 80 L22 80 C20 74 24 70 16 60 C0 40 20 20 6 0 Z" fill="#fff" stroke="#333" stroke-width=".8"/>` +
        `<g transform="translate(54 14) scale(.82)">${horseRearing()}</g>` +
        `<g transform="translate(50 96)"><circle r="9" fill="#d40000" stroke="#7a0000"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(7 * Math.cos((a * Math.PI) / 180)).toFixed(2)}" cy="${(7 * Math.sin((a * Math.PI) / 180)).toFixed(2)}" r="4" fill="#d40000" stroke="#7a0000" stroke-width=".6"/>`).join("")}<circle r="3" fill="#f2c200"/></g><path d="M0 80 H100" stroke="#333" stroke-width="1"/><path d="M50 0 V80" stroke="#333" stroke-width="1"/>`, "", L);
    case "RP": // top left: red cross on white; top right: white wheel on red; bottom: gold lion on black; a leaf crown above
      return shield(`<rect width="50" height="56" fill="#fff"/><rect x="21" width="8" height="56" fill="#d40000"/><rect y="24" width="50" height="8" fill="#d40000"/>` +
        `<path d="M50 0 H100 V56 H50 Z" fill="#d40000"/><g transform="translate(75 28)" fill="none" stroke="#fff" stroke-width="3"><circle r="13"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M0 0 L${(13 * Math.cos((i * Math.PI) / 3)).toFixed(2)} ${(13 * Math.sin((i * Math.PI) / 3)).toFixed(2)}"/>`).join("")}</g>` +
        `<rect y="56" width="100" height="64" fill="#111"/><g transform="translate(28 58) scale(1.15)">${lionRampant("#f2c200", "#7a5a00", "#d40000")}</g><path d="M0 56 H100 M50 0 V56" stroke="#333"/>`, crownGold(0, 70), L);
    case "SL": // quartered: silver lion on blue | red cross on white / gold with a red band and three small eagles | gold lion on black
      return shield(`<rect width="50" height="56" fill="#0d47a1"/><g transform="translate(8 6) scale(.95)">${lionRampant("#fff", "#333", "#d40000")}</g>` +
        `<rect x="50" width="50" height="56" fill="#fff"/><rect x="71" width="8" height="56" fill="#d40000"/><rect x="50" y="24" width="50" height="8" fill="#d40000"/>` +
        `<rect y="56" width="50" height="64" fill="#f5c400"/><path d="M0 70 L50 108 L50 120 L0 82 Z" fill="#d40000"/>${[[10, 72], [24, 83], [38, 94]].map(([x, y]) => `<g transform="translate(${x - 5} ${y - 4}) scale(.17)">${eagle("#fff", "#fff", "#fff")}</g>`).join("")}` +
        `<rect x="50" y="56" width="50" height="64" fill="#111"/><g transform="translate(56 60) scale(.95)">${lionRampant("#f2c200", "#7a5a00", "#d40000")}</g><path d="M0 56 H100 M50 0 V120" stroke="#333"/>`, "", L);
    case "SN": // ten bars black and gold, the green rue crown diagonally
      return shield(`${bars(10, "#111", "#f5c400")}${crancelin(-4, 6, 104, 106)}`, "", L);
    case "ST": // top: Saxony's bars + rue crown, a black eagle on white in the corner; bottom: a black bear on a red brick wall, on white
      return shield(`<rect width="100" height="56" fill="#f5c400"/>${bars(6, "#111", "#f5c400", 0, 0, 100, 56)}${crancelin(-4, 2, 100, 50, 9)}<rect x="66" width="34" height="26" fill="#fff"/><g transform="translate(70 1) scale(.42)">${eagle("#111", "#f2c200")}</g>` +
        `<rect y="56" width="100" height="64" fill="#fff"/><g transform="translate(26 62) scale(1.0)">${bearWalking()}</g><g fill="#d40000" stroke="#fff" stroke-width="1"><rect x="18" y="90" width="64" height="9"/><rect x="18" y="99" width="64" height="9"/><rect x="18" y="84" width="9" height="7"/><rect x="36" y="84" width="9" height="7"/><rect x="55" y="84" width="9" height="7"/><rect x="73" y="84" width="9" height="7"/></g><path d="M0 56 H100" stroke="#333"/>`, "", L);
    case "SH": // split: gold with two blue lions passant | red with a silver nettle leaf
      return shield(`<rect width="50" height="120" fill="#f5c400"/><rect x="50" width="50" height="120" fill="#d40000"/>` +
        [22, 62].map((y) => `<g transform="translate(5 ${y}) scale(.68)">${lionPassant("#1565c0", "#0d2f6b", "#d40000")}</g>`).join("") +
        `<path d="M56 6 L62 14 L58 18 L66 24 L60 30 L68 38 L60 44 L68 52 L60 58 L68 66 L60 72 L68 80 L60 86 L66 94 L58 98 L62 104 L56 110 L56 6 Z" fill="#eee" stroke="#555" stroke-width=".8" transform="translate(6 0)"/><path d="M50 0 V120" stroke="#333"/>`, "", L);
    case "TH": { // blue, lion striped red and white, eight white stars, crowned lion
      const p = id("t");
      const stars = [[14, 14], [86, 14], [10, 44], [90, 44], [12, 76], [88, 76], [30, 102], [70, 102]].map(([x, y]) => star(x, y, 6)).join("");
      return shield(`<defs>${striped(p)}</defs><rect width="100" height="120" fill="#1e88e5"/>${stars}<g transform="translate(22 18) scale(1.45)">${lionRampant(`url(#${p})`, "#222", "#f2c200")}</g>`, "", L);
    }
  }
}

// ───────────────────────── general-question pictures ─────────────────────────
const emblemBundesadler = () => shield(`<rect width="100" height="120" fill="#f5c400"/><g transform="translate(14 14) scale(1.2)">${eagle("#111", "#d40000")}</g>`, "", "Bild 1");
const emblemChiRho = () => svg(100, 130, `<g stroke="#111" stroke-width="7" fill="none" stroke-linecap="round"><path d="M50 14 V118"/><path d="M16 40 L84 100 M84 40 L16 100"/><path d="M50 16 C72 16 72 50 50 50"/></g>`, "Bild 2");
const emblemKreuz = () => svg(100, 130, `<rect x="5" y="15" width="90" height="100" fill="#1f3b57"/><path d="M38 15 H62 L58 52 L95 48 V82 L58 78 L62 115 H38 L42 78 L5 82 V48 L42 52 Z" fill="#111"/><path d="M42 17 H58 L55 55 L93 52 V78 L55 75 L58 113 H42 L45 75 L7 78 V52 L45 55 Z" fill="#a8b4bc"/>`, "Bild 3");
const emblemDdr = () => svg(100, 130, `<g transform="translate(50 64)"><circle r="40" fill="#f2c200"/><circle r="30" fill="#d40000"/>` +
  Array.from({ length: 18 }, (_, i) => { const a = Math.PI * 0.55 + (i / 17) * Math.PI * 1.9; return `<ellipse cx="${(35 * Math.cos(a)).toFixed(1)}" cy="${(35 * Math.sin(a)).toFixed(1)}" rx="3" ry="6" transform="rotate(${((a * 180) / Math.PI + 90).toFixed(0)} ${(35 * Math.cos(a)).toFixed(1)} ${(35 * Math.sin(a)).toFixed(1)})" fill="#c99700"/>`; }).join("") +
  `<g stroke="#f2c200" stroke-width="4" fill="none" stroke-linecap="round"><path d="M0 -22 V22"/><path d="M-12 -22 H12"/><path d="M-14 20 L0 -16 L14 20"/><path d="M-18 6 Q0 22 18 6"/></g>` +
  `<path d="M-38 26 L-20 36 L0 30 L20 36 L38 26 L40 34 L20 44 L0 38 L-20 44 L-40 34 Z" fill="#111"/><path d="M-39 31 L-20 41 L0 35 L20 41 L39 31" stroke="#d40000" stroke-width="3" fill="none"/><path d="M-40 36 L-20 46 L0 40 L20 46 L40 36" stroke="#f2c200" stroke-width="3" fill="none"/></g>`, "Bild 4");

function flagUsa() {
  let s = "";
  for (let i = 0; i < 13; i++) s += `<rect y="${(i * 66) / 13}" width="120" height="${66 / 13 + 0.2}" fill="${i % 2 ? "#fff" : "#b22234"}"/>`;
  s += `<rect width="50" height="${(66 / 13) * 7}" fill="#3c3b6e"/>`;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) s += star(5 + c * 8, 4.5 + r * 7, 1.8);
  return svg(120, 66, s, "Bild 1");
}
const flagEu = () => svg(120, 80, `<rect width="120" height="80" fill="#003399"/>${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return star(60 + 26 * Math.sin(a), 40 - 26 * Math.cos(a), 5, "#ffcc00"); }).join("")}`, "Bild 2");
const flagUn = () => svg(120, 80, `<rect width="120" height="80" fill="#4b92db"/><g transform="translate(60 40)" fill="none" stroke="#fff" stroke-width="1.6"><circle r="16"/><circle r="10"/><circle r="4"/><path d="M-16 0 H16 M0 -16 V16 M-11 -11 L11 11 M11 -11 L-11 11"/><path d="M-20 14 C-30 0 -26 -16 -16 -24 M20 14 C30 0 26 -16 16 -24" stroke-width="3"/></g>`, "Bild 3");
const flagEmblem = () => svg(120, 80, `<rect width="120" height="80" fill="#003399"/><g transform="translate(60 40)" stroke="#ffcc00" fill="none" stroke-width="5" stroke-linecap="round"><path d="M10 -9 A13 13 0 1 0 10 9"/><path d="M0 -30 V-20 M0 20 V30 M-30 0 H-20 M20 0 H30"/><circle cx="21" cy="-21" r="2.5" fill="#ffcc00"/><circle cx="-21" cy="21" r="2.5" fill="#ffcc00"/><circle cx="-21" cy="-21" r="2.5" fill="#ffcc00"/></g>`, "Bild 4");

function ballot(n: number, first: number[], second: number[]) {
  const rows = ["Partei A", "Partei B", "Partei C", "Partei D"];
  let s = `<rect width="200" height="150" fill="#fff" stroke="#222"/><text x="12" y="20" font-size="15" font-family="sans-serif" font-weight="700">${n}</text>` +
    `<text x="100" y="18" text-anchor="middle" font-size="11" font-family="sans-serif" font-weight="700">Stimmzettel (Muster)</text><text x="100" y="32" text-anchor="middle" font-size="9" font-family="sans-serif">Sie haben 2 Stimmen</text>` +
    `<text x="52" y="48" text-anchor="middle" font-size="8.5" font-family="sans-serif" font-weight="700">Erststimme</text><text x="148" y="48" text-anchor="middle" font-size="8.5" font-family="sans-serif" font-weight="700" fill="#1565c0">Zweitstimme</text>`;
  rows.forEach((r, i) => {
    const y = 56 + i * 22;
    s += `<rect x="6" y="${y}" width="94" height="20" fill="none" stroke="#999"/><rect x="100" y="${y}" width="94" height="20" fill="none" stroke="#1565c0"/>` +
      `<text x="10" y="${y + 13}" font-size="8" font-family="sans-serif">Kandidat/in ${i + 1}</text><text x="128" y="${y + 13}" font-size="8" font-family="sans-serif" fill="#1565c0">${r}</text>` +
      `<circle cx="88" cy="${y + 10}" r="6" fill="#fff" stroke="#222"/><circle cx="112" cy="${y + 10}" r="6" fill="#fff" stroke="#1565c0"/>`;
    if (first.includes(i)) s += `<path d="M84 ${y + 6} l8 8 M92 ${y + 6} l-8 8" stroke="#111" stroke-width="2"/>`;
    if (second.includes(i)) s += `<path d="M108 ${y + 6} l8 8 M116 ${y + 6} l-8 8" stroke="#111" stroke-width="2"/>`;
  });
  return s;
}
/** four ballot papers of a Bundestagswahl, numbered 1–4: (1) one Erststimme + one Zweitstimme; (2) two Zweitstimmen; (3) two Erststimmen; (4) three Erststimmen */
const stimmzettel = () => svg(410, 310, [ballot(1, [0], [1]), ballot(2, [], [0, 2]), ballot(3, [1, 2], []), ballot(4, [0, 1, 2], [])].map((b, i) => `<g transform="translate(${(i % 2) * 210} ${Math.floor(i / 2) * 160})">${b}</g>`).join(""), "Vier Stimmzettel, nummeriert 1 bis 4");

/** the Reichstag building (seat of the Bundestag): a long classical front with a portico, four corner towers and the glass dome */
const bundestag = () => svg(240, 140, `<rect width="240" height="140" fill="#dfeefa"/><rect y="118" width="240" height="22" fill="#9ccc65"/>` +
  `<g fill="#d9cfb8" stroke="#6d6250" stroke-width="1"><rect x="20" y="58" width="200" height="60"/><rect x="14" y="40" width="34" height="78"/><rect x="192" y="40" width="34" height="78"/><rect x="88" y="52" width="64" height="66"/><path d="M84 52 L120 34 L156 52 Z"/></g>` +
  `<g stroke="#6d6250" stroke-width="2">${[96, 106, 116, 126, 136, 146].map((x) => `<path d="M${x} 58 V112"/>`).join("")}</g>` +
  `<g fill="#8e8572">${[26, 34, 58, 70, 166, 178, 200, 208].map((x) => `<rect x="${x}" y="72" width="6" height="12"/><rect x="${x}" y="92" width="6" height="12"/>`).join("")}</g>` +
  `<path d="M92 34 A28 26 0 0 1 148 34 Z" fill="#cfe8f5" stroke="#5b7083" stroke-width="1.4"/>${[100, 110, 120, 130, 140].map((x) => `<path d="M${x} 34 Q120 ${8} ${x === 120 ? 120 : x} 34" fill="none" stroke="#5b7083" stroke-width=".6"/>`).join("")}<path d="M96 24 H144 M100 16 H140" stroke="#5b7083" stroke-width=".6"/>`, "Ein großes Gebäude mit Kuppel aus Glas");

// ───────────────────────── public API ─────────────────────────
export type PictureSet = { kind: "options"; options: string[] } | { kind: "stem"; svg: string };

/** the drawing(s) for a picture id; null = no faithful drawing (the question is held, never served) */
export function pictureFor(pid: string): PictureSet | null {
  if (pid === "emblems-bund") return { kind: "options", options: [emblemBundesadler(), emblemChiRho(), emblemKreuz(), emblemDdr()] };
  if (pid === "flaggen") return { kind: "options", options: [flagUsa(), flagEu(), flagUn(), flagEmblem()] };
  if (pid === "stimmzettel") return { kind: "stem", svg: stimmzettel() };
  if (pid === "bundestag") return { kind: "stem", svg: bundestag() };
  // RR-482 round 3: a map of Germany with the four Länder of MAP_OPTIONS numbered 1–4 ("Made with Natural Earth, public domain")
  const k = pid.match(/^karte-([A-Z]{2})$/);
  if (k && k[1] in MAP_OPTIONS) {
    const svg = (karten as { maps: Record<string, string> }).maps[k[1]];
    return svg ? { kind: "stem", svg } : null;
  }
  const m = pid.match(/^wappen-([A-Z]{2})$/);
  if (m && m[1] in COAT_OPTIONS) {
    const land = m[1] as BundeslandCode;
    return { kind: "options", options: COAT_OPTIONS[land].map((c, i) => coat(c).replace('aria-label="Wappen"', `aria-label="Bild ${i + 1}"`)) };
  }
  return null;
}

/** one coat by itself (for the render check) */
export const coatSvg = (code: BundeslandCode) => coat(code);
export { LAND_NAME };
