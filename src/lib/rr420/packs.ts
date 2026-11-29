/**
 * RR-420 GZ-04 · the six Schreiben/Sprechen packs (A1, A2, B1 Pack 2, B2, C1, C2), read from the content file's `pack_markdown`.
 *
 * The owner's rule: CC never rewrites content. This module only cuts each pack into practice units and decides, per unit, which
 * blocks are the TASK (shown before the learner submits) and which are the MODEL ANSWERS (shown only after). Every block is the
 * pack's own text; the renderer shows it as it is (bold, italic, lists, tables, quotes).
 *
 * Units:
 *   - Schreiben "# Aufgabe x.y — …": task = the blocks before the first "## sehr gut | gut | nicht bestanden" (or, in C2 Teil 1,
 *     the passage and the "Nr. | Wort" columns of the solution table); after submit, the whole Aufgabe.
 *   - A1 Schreiben Teil 1 "## Modelltest N — …" (a form): task = text and form; the 5 details of "Lösung" are checked after submit.
 *   - "# Zusatz — …": each "**Zn …**" paragraph is one task; after submit, the whole Zusatz section.
 *   - Sprechen "# Teil N — …": one unit per "**Modelltest N …**" / "**Übungstest N …**" (or per "## Modelltest N" in B1 Pack 2);
 *     task = the Teil's introduction + the unit's task blocks (+ the first column of a card table: the card words); after submit,
 *     the whole Teil, so every model and every note of that Teil is shown, none dropped.
 *   - B1 Pack 2 adds models to Pack 1 tasks ("· NEU", "Modelltest 1 — NEU"): the task is Pack 1's own task text (RR-401 data).
 * Pure: no database, no network.
 */
import { CONTENT, type Level } from "./content";

export type Block =
  | { t: "h"; level: number; text: string }
  | { t: "p"; text: string }
  | { t: "quote"; blocks: Block[] }
  | { t: "list"; items: { depth: number; ordered: boolean; text: string }[] }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "hr" };

const LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function tokenize(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (/^---\s*$/.test(l)) { out.push({ t: "hr" }); i++; continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) { out.push({ t: "h", level: h[1].length, text: h[2].trim() }); i++; continue; }
    if (/^\s*>/.test(l)) {
      const inner: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { inner.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
      out.push({ t: "quote", blocks: tokenize(inner.join("\n")) });
      continue;
    }
    if (/^\s*\|/.test(l)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      const body = rows.slice(1).filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
      out.push({ t: "table", head: rows[0], rows: body });
      continue;
    }
    if (LIST.test(l)) {
      const items: { depth: number; ordered: boolean; text: string }[] = [];
      while (i < lines.length && lines[i].trim()) {
        const m = LIST.exec(lines[i]);
        if (m) items.push({ depth: Math.floor(m[1].replace(/\t/g, "  ").length / 2), ordered: /\d/.test(m[2]), text: m[3] });
        else if (items.length && /^\s+\S/.test(lines[i])) items[items.length - 1].text += " " + lines[i].trim();
        else break;
        i++;
      }
      out.push({ t: "list", items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*\||---\s*$)/.test(lines[i]) && !(para.length && LIST.test(lines[i]))) { para.push(lines[i].trim()); i++; }
    out.push({ t: "p", text: para.join("\n") });
  }
  return out;
}

export type PackModule = "schreiben" | "sprechen";
export type UnitKind = "write" | "form" | "rewrite" | "speak";
export type PackUnit = {
  id: string; // stable, e.g. "b2-s-1-3", "a1-form-mt2", "c2-sp-t1-mt4"
  level: Level;
  module: PackModule;
  kind: UnitKind;
  /** the section ("Schreiben, Teil 1: Forumsbeitrag (ca. 150 Wörter)") and the unit's own heading */
  section: string;
  title: string;
  /** the Modelltest / Übungstest the unit belongs to, when the pack names one */
  test: number | null;
  task: Block[];
  /** what is shown after submit: the pack's own blocks for this unit (or its whole Teil) */
  model: Block[];
  /** form: the 5 details of "Lösung"; rewrite: the 10 passages with their fixed word, solution and note */
  solution?: string[];
  rewrite?: { n: string; word: string; solution: string; note: string }[];
  /** B1 Pack 2 only: the unit adds models to a Pack 1 task (RR-401); the task text is Pack 1's */
  pack1?: string;
};

const LEVEL_RE = /^(sehr gut|gut|nicht bestanden)$/;
const MARKER = /^\*\*(Modelltest|Übungstest) (\d)\b/;
const modelStart = (b: Block): boolean => {
  if (b.t === "table") return true;
  if (b.t === "h" && LEVEL_RE.test(b.text)) return true;
  if (b.t === "quote") { const f = b.blocks[0]; return !!f && f.t === "p" && /^\*\*Model(?!ltest)/.test(f.text); }
  if (b.t === "p") return /^\*\*(Model(?!ltest)|sehr gut|gut|nicht bestanden|Nicht bestanden|Notes|A:|B:|Prüfer|Kandidat|Teil \d \()/.test(b.text) || /^\*\((Z\d )?note/i.test(b.text);
  return false;
};
const testOf = (s: string) => { const m = /(Modelltest|Übungstest) (\d)/.exec(s); return m ? Number(m[2]) : null; };
const slug = (s: string) => s.toLowerCase().replace(/\./g, "-");

type Seg = { head: Block & { t: "h" }; blocks: Block[] };

export function packUnits(level: Level, md: string = CONTENT.levels[level].pack_markdown): PackUnit[] {
  const all = tokenize(md.replace(/^\s*---\n[\s\S]*?\n---\n/, ""));
  // segments: every h1, and every h2 "Modelltest N" (the A1 forms; the B1 Pack 2 Sprechen tests)
  const segs: Seg[] = [];
  for (const b of all) {
    if (b.t === "h" && (b.level === 1 || (b.level === 2 && /^Modelltest \d/.test(b.text)))) segs.push({ head: b, blocks: [] });
    else if (segs.length) segs[segs.length - 1].blocks.push(b);
  }
  const L = level.toLowerCase();
  const units: PackUnit[] = [];
  let module: PackModule | null = null;
  let section = "";
  let sectionIntro: Block[] = [];
  let mt: number | null = null; // B1 Pack 2 Sprechen: the current "## Modelltest N"
  for (const s of segs) {
    const text = s.head.text;
    const body = s.blocks.filter((b) => b.t !== "hr");
    const sec = /^Teil ([A-D]) — (.+)$/.exec(text);
    if (s.head.level === 1 && sec) {
      section = sec[2];
      module = /^Schreiben/.test(section) ? "schreiben" : /^Sprechen/.test(section) ? "sprechen" : null;
      sectionIntro = body;
      mt = null;
      continue;
    }
    if (!module) continue;
    const aufg = /^Aufgabe (\d\.\d) — (.+)$/.exec(text);
    if (module === "schreiben" && aufg) {
      const neu = /· NEU/.test(text);
      const table = body.find((b) => b.t === "table") as (Block & { t: "table" }) | undefined;
      const rewriting = !!table && table.head.join("|").startsWith("Nr.|Wort|Lösung");
      const cut = body.findIndex((b) => (b.t === "h" && LEVEL_RE.test(b.text)) || b.t === "table");
      const own = cut < 0 ? body : body.slice(0, cut);
      const task = [...sectionIntro, ...own, ...(rewriting ? [{ t: "table" as const, head: table!.head.slice(0, 2), rows: table!.rows.map((r) => r.slice(0, 2)) }] : [])];
      units.push({
        id: `${L}-s-${slug(aufg[1])}`, level, module, kind: rewriting ? "rewrite" : "write", section, title: `Aufgabe ${aufg[1]} — ${aufg[2]}`,
        test: testOf(text) ?? (level === "B1" ? Number(aufg[1].split(".")[1]) : null), task, model: [{ t: "h", level: 2, text: `Aufgabe ${aufg[1]} — ${aufg[2]}` }, ...body],
        ...(rewriting ? { rewrite: table!.rows.map((r) => ({ n: r[0], word: r[1], solution: r[2], note: r[3] ?? "" })) } : {}),
        ...(neu ? { pack1: aufg[1] } : {}),
      });
      continue;
    }
    if (module === "schreiben" && s.head.level === 2) {
      // A1 Teil 1: a form; "**Lösung:**" then the five details
      const at = body.findIndex((b) => b.t === "p" && /^\*\*Lösung:\*\*$/.test(b.text));
      const list = body[at + 1];
      if (at < 0 || !list || list.t !== "list") throw new Error(`${level} ${text}: a form without its "Lösung" list`);
      units.push({
        id: `${L}-form-mt${testOf(text)}`, level, module, kind: "form", section, title: text, test: testOf(text),
        task: [...sectionIntro, ...body.slice(0, at)], model: [{ t: "h", level: 2, text }, ...body], solution: list.items.map((x) => x.text),
      });
      continue;
    }
    if (module === "schreiben" && /^Zusatz — /.test(text)) {
      body.forEach((b) => {
        const z = b.t === "p" ? /^\*\*(Z\d)\b/.exec(b.text) : null;
        if (!z || b.t !== "p") return;
        units.push({ id: `${L}-${z[1].toLowerCase()}`, level, module: "schreiben", kind: "write", section: text, title: b.text.split("\n")[0].replace(/^\*\*([^*]+)\*\*.*$/, "$1").replace(/[.:]$/, ""), test: null, task: [b], model: [{ t: "h", level: 2, text }, ...body] });
      });
      continue;
    }
    if (module === "sprechen" && s.head.level === 2) {
      mt = testOf(text);
      if (/NEU/.test(text) && body.length) {
        units.push({ id: `${L}-sp-mt${mt}-neu`, level, module, kind: "speak", section, title: text, test: mt, task: [], model: [{ t: "h", level: 2, text }, ...body], pack1: "sprechen" });
      }
      continue;
    }
    const teil = /^Teil (\d) — (.+)$/.exec(text);
    if (module === "sprechen" && teil) {
      const whole: Block[] = [{ t: "h", level: 2, text: mt ? `Modelltest ${mt} · ${text}` : text }, ...body];
      const marks = body.map((b, i) => (b.t === "p" && MARKER.test(b.text) ? i : -1)).filter((i) => i >= 0);
      if (!marks.length) {
        const cut = body.findIndex(modelStart);
        units.push({ id: `${L}-sp-mt${mt ?? 0}-t${teil[1]}`, level, module, kind: "speak", section, title: text, test: mt, task: cut < 0 ? body : body.slice(0, cut), model: whole });
        continue;
      }
      const intro = body.slice(0, marks[0]);
      marks.forEach((m, k) => {
        const part = body.slice(m, k + 1 < marks.length ? marks[k + 1] : body.length);
        const marker = part[0] as Block & { t: "p" };
        const n = Number(MARKER.exec(marker.text)![2]);
        const own: Block[] = [];
        if (/\((sehr gut|gut|nicht bestanden)\)/.test(marker.text.split("\n")[0].split(":**")[0])) own.push({ t: "p", text: `**${MARKER.exec(marker.text)![1]} ${n}**` });
        else {
          own.push(marker);
          for (const b of part.slice(1)) {
            if (modelStart(b)) {
              if (b.t === "table") own.push({ t: "table", head: b.head.slice(0, 1), rows: b.rows.map((r) => r.slice(0, 1)) });
              break;
            }
            own.push(b);
          }
        }
        units.push({ id: `${L}-sp-t${teil[1]}-mt${n}`, level, module: "sprechen", kind: "speak", section, title: `${text} · ${MARKER.exec(marker.text)![1]} ${n}`, test: n, task: [...intro, ...own], model: whole });
      });
      continue;
    }
  }
  return units;
}

export function allPackUnits(): PackUnit[] {
  return (["A1", "A2", "B1", "B2", "C1", "C2"] as Level[]).flatMap((l) => packUnits(l));
}

/** the pack's preamble (format notes, the model-answer levels, the trademark line): the blocks before the first "# Teil" */
export function packIntro(level: Level): Block[] {
  const all = tokenize(CONTENT.levels[level].pack_markdown.replace(/^\s*---\n[\s\S]*?\n---\n/, ""));
  const at = all.findIndex((b) => b.t === "h" && b.level === 1);
  return (at < 0 ? all : all.slice(0, at)).filter((b) => b.t !== "hr");
}

/** A1 form check: the learner's detail matches the solution after ignoring case, spaces, commas and full stops; a solution with a
 *  note in brackets ("3 (zwei Erwachsene, ein Kind)") also accepts the part before the bracket. */
export function formMatches(given: string, solution: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[.,;:!?]/g, " ").replace(/\s+/g, " ").trim();
  const g = norm(given);
  if (!g) return false;
  const full = norm(solution);
  const short = norm(solution.replace(/\s*\([^)]*\)\s*$/, ""));
  return g === full || g === short;
}
