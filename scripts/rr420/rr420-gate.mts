// RR-420 · `npm run gate:rr420`: every RR-420 gate (scripts/rr420/gates.mts). Pure: no database, no network. Exit 1 on any problem.
import { GATES } from "./gates";

let bad = 0;
for (const [name, gate] of Object.entries(GATES)) {
  const p = gate();
  console.log(`${p.length ? "FAIL" : "PASS"}  ${name}${p.length ? ` (${p.length})` : ""}`);
  for (const x of p.slice(0, 15)) console.log(`        ${x}`);
  if (p.length > 15) console.log(`        … ${p.length - 15} more`);
  bad += p.length;
}
console.log(bad ? `RR-420 gate: ${bad} problem(s)` : "RR-420 gate: all PASS");
process.exit(bad ? 1 : 0);
