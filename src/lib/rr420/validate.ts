/**
 * RR-420 GZ-02 · the shape gate. Every shipped Modelltest must be a complete test in its official shape (SHAPES), every Teil in
 * order, and every item must have exactly one valid key and a WARUM. Pure: returns the list of problems (empty = PASS).
 */
import { SHAPES, buildModelltest, allModelltests, type MtPayload, type Level, type ModuleKey } from "./content";

export function problemsOf(p: MtPayload): string[] {
  const out: string[] = [];
  const where = `${p.level} T${p.test} ${p.module}`;
  const want = SHAPES[p.level]?.[p.module];
  if (!want) return [`${where}: no official shape for this level/module`];
  const got = p.teile.map((t) => t.items.length);
  if (got.join("/") !== want.join("/")) out.push(`${where}: shape ${got.join("/")} differs from the official ${want.join("/")}`);
  p.teile.forEach((t, i) => {
    if (t.n !== i + 1) out.push(`${where}: Teil ${t.n} is out of order (position ${i + 1})`);
    if (!new RegExp(`^Teil ${i + 1}\\b`).test(t.head)) out.push(`${where}: Teil ${i + 1} heading "${t.head}" does not start with "Teil ${i + 1}"`);
    const ids = new Set<string>();
    for (const it of t.items) {
      const w = `${where} Teil ${t.n} ${it.id}`;
      if (ids.has(it.id)) out.push(`${w}: duplicate item id`);
      ids.add(it.id);
      if (!it.stem.trim()) out.push(`${w}: empty stem`);
      if (!it.why.trim()) out.push(`${w}: no WARUM`);
      if (typeof it.answer !== "string" || !it.answer.trim()) { out.push(`${w}: no key`); continue; }
      if (it.text < -1 || it.text >= t.texts.length) out.push(`${w}: points at text ${it.text}, the Teil has ${t.texts.length}`);
      switch (it.kind) {
        case "MC": {
          const opts = it.options ?? [];
          if (opts.length < 2 || opts.length > 4) out.push(`${w}: ${opts.length} options (MC needs 2–4)`);
          const oids = opts.map((o) => o.id);
          if (new Set(oids).size !== oids.length) out.push(`${w}: duplicate option ids`);
          if (oids.join("") !== "abcd".slice(0, oids.length)) out.push(`${w}: option ids ${oids.join(",")} are not a, b, c…`);
          if (opts.some((o) => !o.text.trim())) out.push(`${w}: an empty option`);
          // exactly one key: the answer must be ONE option id ("a,b", "ab" or a letter outside the options fails)
          if (!oids.includes(it.answer)) out.push(`${w}: MC key "${it.answer}" is not exactly one of the options ${oids.join(",")}`);
          break;
        }
        case "RF":
          if (it.options?.length) out.push(`${w}: R/F item with options`);
          if (it.answer !== "R" && it.answer !== "F") out.push(`${w}: R/F key "${it.answer}"`);
          break;
        case "JN":
          if (it.answer !== "Ja" && it.answer !== "Nein") out.push(`${w}: Ja/Nein key "${it.answer}"`);
          break;
        case "MATCH":
          if (!t.letters.length) out.push(`${w}: matching item, but the Teil has no letter list`);
          else if (!t.letters.includes(it.answer)) out.push(`${w}: matching key "${it.answer}" is not in the Teil's letters ${t.letters.join(",")}`);
          break;
      }
    }
    // a matching Teil whose letters are listed must not use "x" unless it is B1 Lesen Teil 3 (the official "no ad fits")
    if (t.letters.includes("x") && !(p.level === "B1" && p.module === "lesen" && t.n === 3)) out.push(`${where} Teil ${t.n}: "x" is only official in B1 Lesen Teil 3`);
    if (p.module === "hoeren") for (const [xi, x] of t.texts.entries()) if (!x.body.trim()) out.push(`${where} Teil ${t.n} text ${xi}: empty script`);
  });
  return out;
}

export function allProblems(build = buildModelltest): { checked: number; items: number; problems: string[] } {
  const problems: string[] = [];
  let checked = 0, items = 0;
  for (const r of allModelltests()) {
    const p = build(r.level as Level, r.module as ModuleKey, r.test);
    checked++;
    items += p.teile.reduce((n, t) => n + t.items.length, 0);
    problems.push(...problemsOf(p));
  }
  return { checked, items, problems };
}
