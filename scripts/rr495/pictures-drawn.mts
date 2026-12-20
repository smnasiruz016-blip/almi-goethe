// RR-495 · every picture id an active catalogue row names (from the read-only export) resolves to a real drawing in this checkout.
//   npx tsx scripts/rr495/pictures-drawn.mts <export.json>
import { readFileSync } from "node:fs";
import { pictureFor } from "../../src/lib/rr482b/pictures";

const d = JSON.parse(readFileSync(process.argv[2], "utf8"));
const ids = new Map<string, number>();
for (const x of d.exam) if (x.payload?.picture) ids.set(x.payload.picture, (ids.get(x.payload.picture) ?? 0) + 1);
let bad = 0;
for (const [id, n] of ids) {
  const p = pictureFor(id) as unknown;
  const s = JSON.stringify(p ?? null);
  const drawn = p !== null && /<svg|<path|<rect|<circle|<polygon/.test(s);
  if (!drawn) { bad++; console.log(`NOT DRAWN ${id} (${n} rows)`); }
}
console.log(`picture ids ${ids.size} · rows ${[...ids.values()].reduce((a, b) => a + b, 0)} · not drawn ${bad}`);
process.exit(bad ? 1 : 0);
