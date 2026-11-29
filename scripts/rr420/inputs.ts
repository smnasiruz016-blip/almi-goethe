// RR-420 · the shipped inputs, copied byte for byte from C:\Projects\_handoffs\factory\AlmiGoethe, and their pinned md5 (from the
// command and from RR420_inputs_md5.txt, whose own md5 is pinned here). Anything that differs is a STOP, never a "fix".
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const INPUT_DIR = join(process.cwd(), "src", "content", "rr420");
export const PINNED: Record<string, string> = {
  "RR420_inputs_md5.txt": "00b755ef45b9a8c4005f887cf634e395",
  "almigoethe_content_v1.json": "441dbcf1b27c732b13712ff0523b16bd",
  "AlmiGoethe_Step1_SourceOfTruth_2026-11-28.md": "34c6121a25067c495343a22ec67af7bc",
};
export const md5 = (b: Buffer | string) => createHash("md5").update(b).digest("hex");

/** every input whose bytes differ from its pin, or from the factory manifest's line for it */
export function md5Problems(dir = INPUT_DIR): string[] {
  const out: string[] = [];
  const manifestFile = join(dir, "RR420_inputs_md5.txt");
  const lines = existsSync(manifestFile) ? readFileSync(manifestFile, "utf8").split(/\r?\n/) : [];
  const listed = new Map(lines.map((l) => /^([0-9a-f]{32})\s+\*?(.+)$/.exec(l.trim())).filter(Boolean).map((m) => [m![2].split("/").pop()!, m![1]]));
  for (const [name, pin] of Object.entries(PINNED)) {
    const f = join(dir, name);
    if (!existsSync(f)) { out.push(`${name}: missing`); continue; }
    const got = md5(readFileSync(f));
    if (got !== pin) out.push(`${name}: md5 ${got}, pinned ${pin}`);
    if (name !== "RR420_inputs_md5.txt" && listed.get(name) !== pin) out.push(`${name}: the factory manifest says ${listed.get(name) ?? "nothing"}, pinned ${pin}`);
  }
  return out;
}
