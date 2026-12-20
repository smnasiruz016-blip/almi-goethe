// RR-482 round 2 · render every catalogue drawing to PNG contact sheets, for a human look (usage: tsx scripts/rr482/render-pictures.mts <outDir>).
import { writeFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";
import { pictureFor, coatSvg } from "../../src/lib/rr482b/pictures";
const OUT = process.argv[2] ?? "rr482b-render";
mkdirSync(OUT, { recursive: true });
const codes = ["BW", "BY", "BE", "BB", "HB", "HH", "HE", "MV", "NI", "NW", "RP", "SL", "SN", "ST", "SH", "TH"] as const;
async function png(svg: string, w: number) { return sharp(Buffer.from(svg), { density: 200 }).resize(w).flatten({ background: "#ffffff" }).png().toBuffer(); }
async function sheet(name: string, svgs: string[], w: number, cols: number) {
  const tiles = await Promise.all(svgs.map((s) => png(s, w)));
  const metas = await Promise.all(tiles.map((t) => sharp(t).metadata()));
  const h = Math.max(...metas.map((m) => m.height ?? w));
  const rows = Math.ceil(tiles.length / cols);
  await sharp({ create: { width: cols * (w + 10), height: rows * (h + 10), channels: 3, background: "#cccccc" } })
    .composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * (w + 10) + 5, top: Math.floor(i / cols) * (h + 10) + 5 })))
    .png().toFile(`${OUT}/${name}.png`);
}
await sheet("coats", codes.map((c) => coatSvg(c)), 150, 8);
const e = pictureFor("emblems-bund")!, f = pictureFor("flaggen")!;
await sheet("emblems", [...(e.kind === "options" ? e.options : []), ...(f.kind === "options" ? f.options : [])], 170, 4);
const s = pictureFor("stimmzettel")!, b = pictureFor("bundestag")!;
await sheet("stem", [s.kind === "stem" ? s.svg : "", b.kind === "stem" ? b.svg : ""], 420, 2);
writeFileSync(`${OUT}/done.txt`, "ok");
console.log("rendered");
