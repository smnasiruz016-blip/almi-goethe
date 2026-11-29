/**
 * RR-420 GZ-04 · the pack gate: a unit's TASK view must hold no model answer, and nothing of the pack may be lost (every block of the
 * pack's Schreiben/Sprechen sections is in at least one unit's model view). Pure; returns the problems (empty = PASS).
 */
import { packUnits, tokenize, type Block, type PackUnit } from "./packs";
import { CONTENT, RR420_LEVELS } from "./content";

const leaks = (bs: Block[], rewrite: boolean): string[] => {
  const out: string[] = [];
  for (const b of bs) {
    if (b.t === "h" && /^(sehr gut|gut|nicht bestanden)$/.test(b.text)) out.push(`level heading "${b.text}"`);
    if (b.t === "quote") { const f = b.blocks[0]; if (f && f.t === "p" && /^\*\*Model(?!ltest)/.test(f.text)) out.push("a model quote"); out.push(...leaks(b.blocks, rewrite)); }
    if (b.t === "p" && /^\*\*(Model(?!ltest)|A:|B:|Prüfer|Kandidat|Notes|Lösung|sehr gut|nicht bestanden|Nicht bestanden)/.test(b.text)) out.push(`model paragraph "${b.text.slice(0, 40)}"`);
    if (b.t === "p" && /\((sehr gut|gut|nicht bestanden)\)/.test(b.text)) out.push(`a level in "${b.text.slice(0, 40)}"`);
    if (b.t === "table" && b.head.length > (rewrite ? 2 : 1)) out.push(`a table with the answer columns (${b.head.join("|")})`);
    if (b.t === "table" && b.head.some((h) => /Lösung|Antwort|Reaktion|Frage|Bitte|Note/.test(h))) out.push(`a table column ${b.head.join("|")}`);
  }
  return out;
};

export function unitProblems(u: PackUnit): string[] {
  const out = leaks(u.task, u.kind === "rewrite").map((l) => `${u.id}: task shows ${l}`);
  if (!u.model.length) out.push(`${u.id}: no model view`);
  if (!u.task.length && !u.pack1 && u.module === "schreiben") out.push(`${u.id}: a Schreiben unit with no task`);
  if (u.kind === "form" && u.solution?.length !== 5) out.push(`${u.id}: a form needs 5 details, has ${u.solution?.length}`);
  if (u.kind === "rewrite" && (u.rewrite?.length !== 10 || u.rewrite.some((r) => !r.word || !r.solution))) out.push(`${u.id}: a rewrite needs 10 passages with a word and a solution`);
  return out;
}

const key = (b: Block) => JSON.stringify(b);
const flatten = (bs: Block[]): Block[] => bs.flatMap((b) => (b.t === "quote" ? [b, ...flatten(b.blocks)] : [b]));

export function packProblems(): { units: number; problems: string[] } {
  const problems: string[] = [];
  let units = 0;
  for (const level of RR420_LEVELS) {
    const us = packUnits(level);
    units += us.length;
    for (const u of us) problems.push(...unitProblems(u));
    const ids = us.map((u) => u.id);
    for (const d of ids.filter((x, i) => ids.indexOf(x) !== i)) problems.push(`${level}: duplicate unit id ${d}`);
    // nothing lost: every block after the first section heading is shown in some unit's model view
    const all = tokenize(CONTENT.levels[level].pack_markdown.replace(/^\s*---\n[\s\S]*?\n---\n/, ""));
    const start = all.findIndex((b) => b.t === "h" && b.level === 1);
    // a section's introduction ("How it works …") is shown with every task of that section, so the task views count too
    const shown = new Set(us.flatMap((u) => [...flatten(u.model), ...flatten(u.task)]).map(key));
    for (const b of all.slice(start)) {
      if (b.t === "hr" || (b.t === "h" && b.level === 1 && /^Teil [A-D] — /.test(b.text))) continue;
      if (b.t === "h") continue; // headings are shown as each unit's title
      if (!shown.has(key(b))) problems.push(`${level}: a pack block is in no unit: ${key(b).slice(0, 80)}`);
    }
  }
  return { units, problems };
}
