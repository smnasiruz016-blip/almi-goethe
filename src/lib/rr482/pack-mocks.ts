/**
 * RR-482 gap 1 · the six pack mocks (GB1-M01..M03, GB2-M01..M03, factory pack 2026-12, blind key check 360/360) as Modelltest
 * payloads, so the existing runner, scorer, review and audio route serve them. Lesen and Hören become one GoetheItem row each
 * (12 rows); Schreiben and Sprechen are app content (src/lib/rr482/pack-productive.ts), like the RR-420 packs.
 *
 * Nothing is reworded: every text, item, option, key and WARUM is the pack's own. The WARUM shown after submit is the pack's
 * "begruendung", plus its evidence quote ("beleg") where the pack gives one. Each Hören text keeps the pack's own speakers and
 * Edge voices (de-DE, de-AT, de-CH), and each Hören Teil gets its spoken instruction (the pack's "anweisung").
 *
 * Pure: reads only the two JSON files (md5 pinned below).
 */
import b1raw from "@/content/rr482/GOETHE_B1_mocks.json";
import b2raw from "@/content/rr482/GOETHE_B2_mocks.json";
import type { MtItem, MtPayload, MtTeil, MtText } from "@/lib/rr420/content";
import { MT_FORMAT, MT_TOPIC } from "@/lib/rr420/format";
import { OFFICIAL } from "./official";

export const PACK_MD5 = { "GOETHE_B1_mocks.json": "99ad6ae8ceb5a19b45d64f83b6b28056", "GOETHE_B2_mocks.json": "86d1197710e42ff6d439e68af208ccc5" } as const;

import { NARRATOR, RR482_RATE, type SpokenLine } from "./audio";
export { NARRATOR, RR482_RATE, type SpokenLine };

export type PackLevel = "B1" | "B2";
/** a Modelltest text with the pack's own voices (server-side only; the client never gets it) */
export type PackText = MtText & { spoken?: SpokenLine[] };
export type PackTeil = Omit<MtTeil, "texts"> & { texts: PackText[]; intro?: SpokenLine[]; readSeconds?: number };
export type PackPayload = Omit<MtPayload, "teile"> & { teile: PackTeil[]; source: string; mock: string };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const B1 = b1raw as Any;
const B2 = b2raw as Any;

const RF: Record<string, string> = { richtig: "R", falsch: "F" };
const JN: Record<string, string> = { ja: "Ja", nein: "Nein" };
const LET = "abcdefghij".split("");
const why = (i: Any) => (i.beleg ? `${i.begruendung} Beleg: „${i.beleg}“` : String(i.begruendung ?? ""));
const opts = (o: Record<string, string>) => Object.entries(o).map(([id, text]) => ({ id, text }));

function item(n: number, k: number, kind: MtItem["kind"], stem: string, answer: string, w: string, text = -1, options?: { id: string; text: string }[]): MtItem {
  const it: MtItem = { id: `t${n}-${k}`, kind, stem, text, answer, why: w };
  if (options) it.options = options;
  return it;
}

function teil(n: number, head: string, extra: Partial<PackTeil>): PackTeil {
  return { n, head, texts: [], ads: [], opinions: [], letters: [], items: [], ...extra };
}

const exampleLine = (bsp: Any, answerText: string) => `Beispiel (0): ${bsp.aussage ?? bsp.stamm ?? bsp.situation ?? bsp.satz ?? ""} → ${answerText}`.trim();

// ───────────────────────── B1 ─────────────────────────

const linesB1 = (t: Any): SpokenLine[] => t.skript.map((l: Any) => {
  const voice = t.stimmen?.[l.sprecher];
  if (!voice) throw new Error(`no voice for speaker ${l.sprecher} in "${t.titel}"`);
  return { voice, text: String(l.text) };
});
const bodyOf = (sk: Any[]) => sk.map((l: Any) => `${l.sprecher}: ${l.text}`).join("\n");

function b1Lesen(m: Any): PackTeil[] {
  const [t1, t2, t3, t4, t5] = m.lesen.teile;
  const out: PackTeil[] = [];
  out.push(teil(1, `Teil 1 · ${t1.format} · ${t1.items.length} Items · ${t1.zeit_min_empfohlen} Minuten`, {
    anweisung: t1.anweisung, thema: exampleLine(t1.beispiel, t1.beispiel.loesung),
    texts: t1.texte.map((x: Any) => ({ title: x.titel, body: x.text })),
    items: t1.items.map((i: Any, k: number) => item(1, k + 1, "RF", i.aussage, RF[i.loesung], why(i), 0)),
  }));
  const half = Math.ceil(t2.items.length / t2.texte.length);
  out.push(teil(2, `Teil 2 · ${t2.format} · ${t2.items.length} Items · ${t2.zeit_min_empfohlen} Minuten`, {
    anweisung: t2.anweisung, thema: exampleLine(t2.beispiel, `${t2.beispiel.loesung}) ${t2.beispiel.optionen[t2.beispiel.loesung]}`),
    texts: t2.texte.map((x: Any) => ({ title: x.titel, body: x.text })),
    items: t2.items.map((i: Any, k: number) => item(2, k + 1, "MC", i.stamm, i.loesung, why(i), Math.min(t2.texte.length - 1, Math.floor(k / half)), opts(i.optionen))),
  }));
  const ads = opts(t3.anzeigen);
  out.push(teil(3, `Teil 3 · ${t3.format.replace(/ = 0\)/, " = x)")} · ${t3.items.length} Items · ${t3.zeit_min_empfohlen} Minuten`, {
    anweisung: `${t3.anweisung} (Auf dieser Seite: x = keine Anzeige passt.)`, thema: `${t3.einleitung} ${exampleLine(t3.beispiel, t3.beispiel.loesung)}`,
    ads, letters: [...ads.map((a) => a.id), "x"],
    items: t3.items.map((i: Any, k: number) => item(3, k + 1, "MATCH", `${i.nr}. ${i.situation}`, i.loesung === "0" ? "x" : i.loesung, why(i))),
  }));
  out.push(teil(4, `Teil 4 · ${t4.format} · ${t4.items.length} Items · ${t4.zeit_min_empfohlen} Minuten`, {
    anweisung: t4.anweisung, thema: `${t4.einleitung} Beispiel (0): ${t4.beispiel.person}: ${t4.beispiel.text} → ${JN[t4.beispiel.loesung]}`, frage: t4.frage,
    opinions: t4.items.map((i: Any) => ({ n: i.nr, who: i.person, text: i.text })),
    items: t4.items.map((i: Any, k: number) => item(4, k + 1, "JN", `${i.nr}. ${i.person}`, JN[i.loesung], why(i))),
  }));
  out.push(teil(5, `Teil 5 · ${t5.format} · ${t5.items.length} Items · ${t5.zeit_min_empfohlen} Minuten`, {
    anweisung: t5.anweisung, thema: `${t5.einleitung} ${exampleLine(t5.beispiel, `${t5.beispiel.loesung}) ${t5.beispiel.optionen[t5.beispiel.loesung]}`)}`,
    texts: t5.texte.map((x: Any) => ({ title: x.titel, body: x.text })),
    items: t5.items.map((i: Any, k: number) => item(5, k + 1, "MC", i.stamm, i.loesung, why(i), 0, opts(i.optionen))),
  }));
  return out;
}

const playsWord = (p: number) => (p === 2 ? "zweimal hören" : "einmal hören");

function b1Hoeren(m: Any): PackTeil[] {
  return m.hoeren.teile.map((t: Any) => {
    const n = t.teil as number;
    const all = t.texte.flatMap((x: Any) => x.items);
    const texts: PackText[] = t.texte.map((x: Any) => ({ title: x.titel, body: bodyOf(x.skript), spoken: linesB1(x) }));
    const base = { anweisung: t.anweisung, intro: [{ voice: NARRATOR, text: String(t.anweisung) }], readSeconds: t.lesezeit_s, texts };
    const head = `Teil ${n} · ${t.format} · ${all.length} Items · ${playsWord(t.abspielen)}`;
    let k = 0;
    if (n === 4) {
      const x = t.texte[0];
      const labels = Object.keys(x.personen);
      const ads = labels.map((l, i) => ({ id: LET[i], text: x.personen[l] }));
      const letterOf = (l: string) => { const i = labels.indexOf(l); if (i < 0) throw new Error(`unknown speaker ${l}`); return LET[i]; };
      return teil(n, head, {
        ...base, ads, letters: ads.map((a) => a.id),
        thema: `Beispiel (0): ${x.beispiel.aussage} → ${letterOf(x.beispiel.loesung)}) ${x.personen[x.beispiel.loesung]}`,
        items: x.items.map((i: Any) => item(n, ++k, "MATCH", `${i.nr}. ${i.aussage}`, letterOf(i.loesung), why(i))),
      });
    }
    const items: MtItem[] = [];
    t.texte.forEach((x: Any, xi: number) => x.items.forEach((i: Any) => {
      if (i.typ === "richtig_falsch") items.push(item(n, ++k, "RF", `${i.nr}. ${i.aussage}`, RF[i.loesung], why(i), xi));
      else items.push(item(n, ++k, "MC", `${i.nr}. ${i.stamm}`, i.loesung, why(i), xi, opts(i.optionen)));
    }));
    return teil(n, head, { ...base, items });
  });
}

// ───────────────────────── B2 ─────────────────────────

const linesB2 = (audio: Any): SpokenLine[] => audio.skript.map((l: Any) => {
  const voice = audio.sprecher?.[l.sprecher]?.edge_voice;
  if (!voice) throw new Error(`no voice for speaker ${l.sprecher}`);
  return { voice, text: String(l.text) };
});
const bodyB2 = (audio: Any) => audio.skript.map((l: Any) => `${audio.sprecher[l.sprecher].rolle}: ${l.text}`).join("\n");

function b2Lesen(m: Any): PackTeil[] {
  const [t1, t2, t3, t4, t5] = m.lesen.teile;
  const head = (t: Any) => `Teil ${t.teil} · ${t.typ} · ${t.items.length} Items · ${t.minuten} Minuten`;
  const s2 = opts(t2.saetze);
  const h5 = opts(t5.ueberschriften);
  return [
    teil(1, head(t1), {
      anweisung: t1.anweisung, thema: `${t1.kontext} ${t1.thema ?? ""} ${exampleLine(t1.beispiel, t1.beispiel.loesung)}`.replace(/\s+/g, " ").trim(),
      texts: t1.texte.map((x: Any) => ({ id: x.id, title: x.person, body: x.text })), letters: t1.texte.map((x: Any) => x.id),
      items: t1.items.map((i: Any, k: number) => item(1, k + 1, "MATCH", `${i.nr}. ${i.aussage}`, i.loesung, why(i))),
    }),
    teil(2, head(t2), {
      anweisung: t2.anweisung, thema: `${t2.kontext} Beispiel (0): ${t2.beispiel.satz}`,
      texts: [{ title: t2.titel, body: t2.text }], ads: s2, letters: s2.map((x) => x.id),
      items: t2.items.map((i: Any, k: number) => item(2, k + 1, "MATCH", `Lücke ${i.nr}`, i.loesung, why(i))),
    }),
    teil(3, head(t3), {
      anweisung: t3.anweisung, thema: `${t3.kontext} ${exampleLine(t3.beispiel, `${t3.beispiel.loesung}) ${t3.beispiel.optionen[t3.beispiel.loesung]}`)}`,
      texts: [{ title: t3.titel, body: t3.text }],
      items: t3.items.map((i: Any, k: number) => item(3, k + 1, "MC", `${i.nr}. ${i.stamm}`, i.loesung, why(i), 0, opts(i.optionen))),
    }),
    teil(4, head(t4), {
      anweisung: t4.anweisung, thema: `${t4.kontext} ${exampleLine(t4.beispiel, t4.beispiel.loesung)}`, frage: t4.frage,
      texts: t4.texte.map((x: Any) => ({ id: x.id, title: x.person, body: x.text })), letters: t4.texte.map((x: Any) => x.id).filter((id: string) => id !== t4.beispiel.loesung),
      items: t4.items.map((i: Any, k: number) => item(4, k + 1, "MATCH", `${i.nr}. ${i.aussage}`, i.loesung, why(i))),
    }),
    teil(5, head(t5), {
      anweisung: t5.anweisung, thema: `${t5.kontext} ${t5.titel ?? ""} Beispiel (0): ${t5.beispiel.text} → ${t5.beispiel.loesung}) ${t5.ueberschriften[t5.beispiel.loesung]}`.replace(/\s+/g, " ").trim(),
      ads: h5, letters: h5.map((x) => x.id).filter((id) => id !== t5.beispiel.loesung),
      texts: t5.items.map((i: Any) => ({ title: `Abschnitt ${i.nr}`, body: i.text })),
      items: t5.items.map((i: Any, k: number) => item(5, k + 1, "MATCH", `Abschnitt ${i.nr}`, i.loesung, why(i), k)),
    }),
  ];
}

function b2Hoeren(m: Any): PackTeil[] {
  return m.hoeren.teile.map((t: Any) => {
    const n = t.teil as number;
    const recs: Any[] = t.aufnahmen ? (t.beispiel ? [t.beispiel, ...t.aufnahmen] : t.aufnahmen) : [{ situation: t.situation, audio: t.audio, items: t.items }];
    const hasEx = !!(t.aufnahmen && t.beispiel);
    const texts: PackText[] = recs.map((r: Any, i: number) => ({ title: hasEx && i === 0 ? `Beispiel: ${r.situation}` : String(r.situation ?? t.situation ?? `Text ${i + 1}`), body: bodyB2(r.audio), spoken: linesB2(r.audio) }));
    const items: MtItem[] = [];
    let k = 0;
    const add = (i: Any, xi: number) => {
      if (i.format === "richtig/falsch") items.push(item(n, ++k, "RF", `${i.nr}. ${i.aussage}`, RF[i.loesung], why(i), xi));
      else if (i.optionen) items.push(item(n, ++k, "MC", `${i.nr}. ${i.stamm}`, i.loesung, why(i), xi, opts(i.optionen)));
      else items.push(item(n, ++k, "MATCH", `${i.nr}. ${i.aussage}`, i.loesung, why(i), -1));
    };
    if (t.aufnahmen) t.aufnahmen.forEach((r: Any, ri: number) => r.items.forEach((i: Any) => add(i, ri + (hasEx ? 1 : 0))));
    else t.items.forEach((i: Any) => add(i, i.optionen ? 0 : -1));
    const ads = t.optionen ? opts(t.optionen) : [];
    let thema = t.situation ? String(t.situation) : undefined;
    if (hasEx) thema = `Beispiel: ${t.beispiel.items.map((i: Any) => `${i.aussage ?? i.stamm} → ${i.loesung}`).join(" · ")}`;
    else if (t.beispiel) thema = `${thema ?? ""} Beispiel (0): ${t.beispiel.aussage} → ${t.beispiel.loesung}) ${t.optionen?.[t.beispiel.loesung] ?? ""}`.trim();
    return teil(n, `Teil ${n} · ${t.typ} · ${items.length} Items · ${playsWord(t.abspielen)}`, {
      anweisung: t.anweisung, intro: [{ voice: NARRATOR, text: String(t.anweisung) }], readSeconds: t.lesezeit_s,
      texts, ads, letters: ads.map((a) => a.id), thema, items,
    });
  });
}

// ───────────────────────── the rows ─────────────────────────

export type PackMockRef = { level: PackLevel; mock: string; n: number };
export const PACK_MOCKS: PackMockRef[] = [
  ...B1.mocks.map((m: Any, i: number) => ({ level: "B1" as const, mock: String(m.id), n: i + 1 })),
  ...B2.mocks.map((m: Any, i: number) => ({ level: "B2" as const, mock: String(m.id), n: i + 1 })),
];
const rawMock = (r: PackMockRef) => (r.level === "B1" ? B1 : B2).mocks.find((m: Any) => m.id === r.mock);
export const rawPackMock = rawMock;

export function buildPackMock(r: PackMockRef, module: "lesen" | "hoeren"): PackPayload {
  const m = rawMock(r);
  const teile = r.level === "B1" ? (module === "lesen" ? b1Lesen(m) : b1Hoeren(m)) : module === "lesen" ? b2Lesen(m) : b2Hoeren(m);
  return { format: MT_FORMAT, level: r.level, module, test: 100 + r.n, teile, source: `factory pack 2026-12 · ${r.mock}`, mock: r.mock };
}

/** row id, title and time of a pack-mock module (create-only rows; topicTag "modelltest" so the Modelltest runner serves them) */
export const packMockId = (r: PackMockRef, module: "lesen" | "hoeren") => `rr482-${r.level.toLowerCase()}-m${r.n}-${module}`;
export const packMockTitle = (r: PackMockRef, module: "lesen" | "hoeren") => `${r.level} · Übungstest ${r.mock} · ${module === "lesen" ? "Lesen" : "Hören"}`;
/** the URL part of a pack mock ("gb1-m01") */
export const packMockSlug = (r: PackMockRef) => r.mock.toLowerCase();
export const packMockSeconds = (level: PackLevel, module: "lesen" | "hoeren") => OFFICIAL[level][module].minutes * 60;
export { MT_TOPIC };
