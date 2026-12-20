// RR-482 round 3 · the KEY CHECK of the 16 map questions (Land Aufgabe 8, "Welches Bundesland ist …?"), from the drawn geometry.
//   npx tsx scripts/rr482c/map-keycheck.test.mts            GREEN or RED (exit 1)
//   npx tsx scripts/rr482c/map-keycheck.test.mts --red=all  inject every fault below; each must turn the check RED by its own rule
//
// For every Land it reads the SERVED drawing (pictureFor("karte-XX"), the SVG the question page shows) and:
//   M1 finds the numbered arrow whose number is the catalogue key (key 0 → "1" …), takes the point of its arrowhead, and finds which
//      drawn Land contains that point (the top-most shape, city states drawn last). Each shape is identified by its geometry: its
//      path must equal one Land's path in src/content/rr482c/de-laender.json, which make-maps.mts drew from the Natural Earth feature
//      with that ISO 3166-2 code (DE-BW … DE-TH). That Land must be the Land the question asks for.
//   M2 does the same for all four numbers: number n points into MAP_OPTIONS[XX][n − 1] (the PDF's numbering), and exactly those
//      four Länder are filled red.
//   M3 the question is that Land's Aufgabe 8 ("Welches Bundesland ist <name>?", answers 1–4) and Natural Earth's name is the Land's.
//   M4 the drawing names no Land (no name or ISO code in the markup), carries the licence line, and the static file
//      public/einbuergerung/karten/karte-XX.svg is the same drawing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BUNDESLAENDER, BUNDESLAND_CODES, type BundeslandCode } from "../../src/lib/exams/civic-factbase";
import { KATALOG, type Katalog } from "../../src/lib/rr482b/katalog";
import { MAP_OPTIONS } from "../../src/lib/rr482b/picture-ids";
import { pictureFor } from "../../src/lib/rr482b/pictures";

const ROOT = process.cwd();
const RED_FILL = "#d24f37";
type Geo = { order: BundeslandCode[]; laender: Record<string, { name: string; d: string }> };
const GEO = JSON.parse(readFileSync(join(ROOT, "src/content/rr482c/de-laender.json"), "utf8")) as Geo;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

type World = { cat: Katalog; options: Record<string, string[]>; svg: (c: BundeslandCode) => string; file: (c: BundeslandCode) => string; geo: Geo };
const world = (): World => ({
  cat: clone(KATALOG),
  options: clone(MAP_OPTIONS) as Record<string, string[]>,
  svg: (c) => { const p = pictureFor(`karte-${c}`); return p && p.kind === "stem" ? p.svg : ""; },
  file: (c) => readFileSync(join(ROOT, "public/einbuergerung/karten", `karte-${c}.svg`), "utf8"),
  geo: clone(GEO),
});

const ringsOf = (d: string): [number, number][][] =>
  d.split("M").filter(Boolean).map((part) => part.replace(/Z$/, "").split("L").map((xy) => xy.trim().split(/\s+/).map(Number) as [number, number]));
const inRings = (x: number, y: number, rings: [number, number][][]) => {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

function check(w: World): string[] {
  const f: string[] = [];
  const byPath = new Map(Object.entries(w.geo.laender).map(([c, v]) => [v.d, c]));
  for (const c of BUNDESLAND_CODES) {
    const name = BUNDESLAENDER[c].name;
    const q = w.cat.states[c]?.find((x) => x.nr === 8);
    // M3
    if (!q || !q.stem.startsWith("Welches Bundesland ist") || !q.stem.includes(name) || q.options.join() !== "1,2,3,4") { f.push(`M3 ${c}: Aufgabe 8 is not "Welches Bundesland ist ${name}?" with answers 1–4`); continue; }
    if (q.key === null || q.key < 0 || q.key > 3) { f.push(`M3 ${c}: no key`); continue; }
    if (w.geo.laender[c]?.name.normalize("NFC") !== name.normalize("NFC")) f.push(`M3 ${c}: Natural Earth calls the drawn shape "${w.geo.laender[c]?.name}", not ${name}`);
    const svg = w.svg(c);
    if (!svg) { f.push(`M1 ${c}: no drawing served for karte-${c}`); continue; }
    // the drawn Länder, in drawing order, each identified by its geometry
    const shapes = [...svg.matchAll(/<path fill="(#[0-9a-f]{6})" d="([^"]+)"\/>/g)].map((m) => ({ fill: m[1], d: m[2], land: byPath.get(m[2]) }));
    if (shapes.length !== 16 || shapes.some((s) => !s.land)) { f.push(`M1 ${c}: ${shapes.length} shapes drawn, ${shapes.filter((s) => !s.land).length} not a Natural Earth Land`); continue; }
    const at = (x: number, y: number) => [...shapes].reverse().find((s) => inRings(x, y, ringsOf(s.d)))?.land ?? null;
    // the numbered arrows: number → arrowhead point
    const arrows = new Map([...svg.matchAll(/<g class="nr">[\s\S]*?<path d="M([\d.]+) ([\d.]+)L[\s\S]*?<text [^>]*>(\d)<\/text><\/g>/g)].map((m) => [Number(m[3]), [Number(m[1]), Number(m[2])] as const]));
    if ([1, 2, 3, 4].some((n) => !arrows.has(n)) || arrows.size !== 4) { f.push(`M2 ${c}: the numbers drawn are ${[...arrows.keys()].join(",")}, need 1–4`); continue; }
    // M1 the key
    const [kx, ky] = arrows.get(q.key + 1)!;
    const keyed = at(kx, ky);
    if (keyed !== c) f.push(`M1 ${c}: the key is ${q.key + 1}, and arrow ${q.key + 1} points into ${keyed ?? "no Land"}, not ${c} (${name})`);
    // M2 all four numbers and the red fill
    for (const n of [1, 2, 3, 4]) {
      const [x, y] = arrows.get(n)!;
      const want = w.options[c]?.[n - 1];
      const got = at(x, y);
      if (got !== want) f.push(`M2 ${c}: arrow ${n} points into ${got ?? "no Land"}, the PDF's map numbers ${want}`);
      if (got && shapes.find((s) => s.land === got)?.fill !== RED_FILL) f.push(`M2 ${c}: arrow ${n} points into ${got}, which is not filled red`);
    }
    const red = shapes.filter((s) => s.fill === RED_FILL).map((s) => s.land!).sort().join(",");
    if (red !== [...(w.options[c] ?? [])].sort().join(",")) f.push(`M2 ${c}: filled red ${red}, the map numbers ${w.options[c]?.join(",")}`);
    // M4
    for (const other of BUNDESLAND_CODES) if (svg.includes(BUNDESLAENDER[other].name) || svg.includes(`DE-${other}`)) { f.push(`M4 ${c}: the drawing names ${other}`); break; }
    if (!svg.includes("Made with Natural Earth, public domain")) f.push(`M4 ${c}: the licence line is missing`);
    if (w.file(c) !== svg) f.push(`M4 ${c}: public/einbuergerung/karten/karte-${c}.svg is not the served drawing`);
  }
  return f;
}

// ── the injected faults (each must turn the check RED by its own rule) ──
const swapText = (s: string, a: string, b: string) => s.replace(new RegExp(`>${a}</text>`), ">§</text>").replace(new RegExp(`>${b}</text>`), `>${a}</text>`).replace(">§</text>", `>${b}</text>`);
const FAULTS: Record<string, { rule: string; apply: (w: World) => void }> = {
  "a wrong key (Bayern says 3)": { rule: "M1", apply: (w) => { w.cat.states.BY[7].key = 2; } },
  "two numbers swapped on the drawing": { rule: "M1", apply: (w) => { const s = w.svg; w.svg = (c) => (c === "HE" ? swapText(s(c), "3", "4") : s(c)); } },
  "the drawing of another Land served": { rule: "M1", apply: (w) => { const s = w.svg; w.svg = (c) => (c === "SN" ? s("BW") : s(c)); /* SN and ST share one map in the PDF, so another pair */ } },
  "a distractor not the PDF's": { rule: "M2", apply: (w) => { w.options.BW[0] = "SL"; } },
  "a Land shape swapped in the geometry": { rule: "M1", apply: (w) => { const a = w.geo.laender.HB.d; w.geo.laender.HB.d = w.geo.laender.HH.d; w.geo.laender.HH.d = a; } },
  "the map question is another question": { rule: "M3", apply: (w) => { w.cat.states.NW[7].stem = "Welches Bundesland ist Hessen?"; } },
  "the drawing names the Land": { rule: "M4", apply: (w) => { const s = w.svg; w.svg = (c) => s(c).replace("<desc>", `<desc>${BUNDESLAENDER[c].name} · `); } },
  "the static file differs": { rule: "M4", apply: (w) => { const r = w.file; w.file = (c) => (c === "TH" ? r(c).replace("<desc>", "<desc>x") : r(c)); } },
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let bad = 0;
  for (const n of names) {
    const fault = FAULTS[n];
    if (!fault) { console.log(`unknown fault "${n}"`); bad++; continue; }
    const w = world();
    fault.apply(w);
    const fails = check(w);
    const own = fails.filter((x) => x.startsWith(fault.rule));
    if (own.length) console.log(`  RED as expected · ${n} → ${own[0]}`);
    else { console.log(`  NOT RED by ${fault.rule} · ${n} → ${fails[0] ?? "GREEN"}`); bad++; }
  }
  const base = check(world());
  if (base.length) { console.log(`the untouched source is RED: ${base[0]}`); bad++; }
  console.log(bad ? `RR-482c map key check proof: ${bad} fault(s) NOT caught` : `RR-482c map key check proof: all ${names.length} faults RED by their own rule`);
  process.exit(bad ? 1 : 0);
}
const fails = check(world());
if (fails.length) { console.log(`RR-482c map key check: RED (${fails.length})`); for (const x of fails.slice(0, 40)) console.log(`  ${x}`); process.exit(1); }
for (const c of BUNDESLAND_CODES) {
  const q = KATALOG.states[c].find((x) => x.nr === 8)!;
  console.log(`  ${c} Aufgabe 8 · key ${q.key! + 1} → arrow ${q.key! + 1} points into ${c} (${BUNDESLAENDER[c].name}) · 1–4 = ${MAP_OPTIONS[c].join(", ")}`);
}
console.log(`RR-482c map key check: GREEN · 16 of 16 keys point at the asked Land on the served map (Natural Earth geometry)`);
