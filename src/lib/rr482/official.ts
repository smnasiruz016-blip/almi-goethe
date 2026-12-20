/**
 * RR-482 · the official Goethe-Zertifikat format per level, from GERMAN_official_specs_2026-12.md §1 (frozen 18 Dec 2026): items per
 * Teil, how often each Hören Teil is played, the answer type of each Lesen Teil, and the module times. The RR-482 gate checks every
 * Modelltest the product serves against this table, and the format fixes below bring what learners see of the live RR-420 rows in line with it.
 *
 * Pure (no database, no network).
 */
import type { Level, ModuleKey } from "@/lib/rr420/content";

export type OfficialModule = {
  items: number[];
  /** Hören only: plays per Teil (1 = once, 2 = twice) */
  plays?: number[];
  /** Lesen only: the answer type per Teil (MC = a/b/c(/d), RF = richtig/falsch, JN = ja/nein, GAP = sentences into gaps, MATCH) */
  kinds?: ("MC" | "RF" | "JN" | "GAP" | "MATCH")[];
  /** module time in minutes (Hören: about, incl. the answer transfer where the specs say so) */
  minutes: number;
  /** Hören: minutes for transferring answers, included in `minutes` */
  transferMinutes?: number;
};

export const OFFICIAL: Record<Level, Record<ModuleKey, OfficialModule>> = {
  A1: {
    lesen: { items: [5, 5, 5], kinds: ["RF", "MC", "RF"], minutes: 25 },
    hoeren: { items: [6, 4, 5], plays: [2, 1, 2], minutes: 20 },
  },
  A2: {
    lesen: { items: [5, 5, 5, 5], kinds: ["MC", "MC", "MC", "MATCH"], minutes: 30 },
    hoeren: { items: [5, 5, 5, 5], plays: [2, 1, 1, 2], minutes: 30 },
  },
  B1: {
    lesen: { items: [6, 6, 7, 7, 4], kinds: ["RF", "MC", "MATCH", "JN", "MC"], minutes: 65 },
    hoeren: { items: [10, 5, 7, 8], plays: [2, 1, 1, 2], minutes: 40, transferMinutes: 5 },
  },
  B2: {
    lesen: { items: [9, 6, 6, 6, 3], kinds: ["MATCH", "GAP", "MC", "MATCH", "MATCH"], minutes: 65 },
    hoeren: { items: [10, 6, 6, 8], plays: [1, 2, 1, 2], minutes: 40, transferMinutes: 5 },
  },
  C1: {
    lesen: { items: [8, 7, 8, 7], kinds: ["MC", "MC", "GAP", "MATCH"], minutes: 65 },
    hoeren: { items: [6, 9, 8, 7], plays: [1, 2, 1, 2], minutes: 40 },
  },
  C2: {
    lesen: { items: [10, 6, 6, 8], kinds: ["MC", "MATCH", "GAP", "MATCH"], minutes: 80 },
    hoeren: { items: [15, 5, 10], plays: [1, 1, 2], minutes: 35, transferMinutes: 3 },
  },
};

/** "einmal"/"zweimal" → 1/2, read from a Teil heading the same way the runner does */
export const playsOfHead = (head: string) => (/zweimal/i.test(head) ? 2 : /einmal/i.test(head) ? 1 : 0);

/** the answer type a Teil really has, read from its items (a Teil of "Lücke n" items is a gap text) */
export function kindOfTeil(t: { head: string; items: { kind: string; stem: string; options?: unknown[] }[] }): "MC" | "RF" | "JN" | "GAP" | "MATCH" {
  const k = t.items[0]?.kind;
  if (k === "MATCH") return t.items.every((i) => /^Lücke\b|^\(?\d+\)?$/.test(i.stem.trim())) || /Lücke|einfügen/i.test(t.head) ? "GAP" : "MATCH";
  if (k === "MC" || k === "RF" || k === "JN") return k;
  return "MATCH";
}

// ───────────────────────── the format fixes for the live RR-420 Modelltests ─────────────────────────

type TeilLike = { n: number; head: string; items: { id: string }[] };

/**
 * RR-482 · two kinds of format error found in the live RR-420 Modelltests (the content file stays byte for byte; the fix is
 * applied whenever a payload is read for a learner: officialOrder() in src/lib/rr420/modelltest.ts; the 15 row UPDATEs that would
 * store it wait for the owner’s GREEN):
 *   1. B2 Lesen: Teil 2 and Teil 3 are swapped (officially Teil 2 is the gap text and Teil 3 the a/b/c text). Fix: swap the order and
 *      renumber the headings. The item ids are KEPT ("t3-1" stays "t3-1"), so the learners' stored answers still match their items.
 *   2. Hören play counts that differ from the specs: B2 Teil 2 (interview) is played TWICE, A2 Teil 2 (conversation) ONCE.
 *      Fix: the heading's "einmal hören"/"zweimal hören" (the runner reads the play count from it).
 * Every other level was checked against OFFICIAL by the RR-482 gate: no other swapped Teil and no other wrong play count.
 */
export function fixTeile<T extends TeilLike>(level: Level, module: ModuleKey, teile: T[]): T[] {
  let out = teile.map((t) => ({ ...t }));
  if (level === "B2" && module === "lesen" && out.length === 5 && /Mehrfachauswahl/.test(out[1].head) && /Lücke/.test(out[2].head)) {
    const [t2, t3] = [out[1], out[2]];
    out = [out[0], { ...t3, n: 2, head: t3.head.replace(/^Teil 3\b/, "Teil 2") }, { ...t2, n: 3, head: t2.head.replace(/^Teil 2\b/, "Teil 3") }, out[3], out[4]];
  }
  if (module === "hoeren") {
    const want = OFFICIAL[level].hoeren.plays ?? [];
    out = out.map((t, i) => {
      const have = playsOfHead(t.head);
      if (!want[i] || have === want[i]) return t;
      const head = t.head.replace(/\b(einmal|zweimal) hören\b/i, want[i] === 2 ? "zweimal hören" : "einmal hören");
      return { ...t, head };
    });
  }
  return out;
}
