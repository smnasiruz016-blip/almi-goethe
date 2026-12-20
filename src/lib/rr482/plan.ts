/**
 * RR-482 · what the owner's write would do, decided by pure functions (tested without a database).
 *   - CREATE ONLY: 12 new GoetheItem rows, the Lesen and Hören of the six pack mocks (ids rr482-<b1|b2>-m<n>-<lesen|hoeren>), topicTag
 *     "modelltest"; a Hören test whose clips did not ALL pass the listen check is written INACTIVE and listed.
 *   - NOT WRITTEN, listed for the owner's GREEN: the 15 live RR-420 Modelltests whose stored payload is not in the official order /
 *     play count (B2 Lesen ×5, B2 Hören ×5, A2 Hören ×5). The app already shows them in the official form (officialOrder).
 * A row already there and equal is left alone. A row that differs, a twin title, or a near-duplicate text is BLOCKED.
 */
import { MT_TOPIC, isModelltest } from "@/lib/rr420/format";
import type { MtPayload } from "@/lib/rr420/content";
import { officialOrder } from "@/lib/rr420/modelltest";
import { sameJson } from "@/lib/rr420/plan";
import { PACK_MOCKS, buildPackMock, packMockId, packMockSeconds, packMockTitle, type PackPayload } from "./pack-mocks";
import { rr482Clip } from "./audio";

export type Rr482Row = {
  id: string; level: "B1" | "B2"; module: "LESEN" | "HOEREN"; taskType: "LESEN_DETAIL" | "HOEREN_DETAIL"; title: string; prompt: string;
  payload: PackPayload; difficulty: "CORE"; guidanceNote: null; timeLimitSeconds: number; topicTag: string; active: boolean; failedClips: string[];
};

/** every clip id one Hören payload needs (texts + spoken instructions) */
export function clipIdsOf(p: PackPayload): string[] {
  const ids: string[] = [];
  for (const t of p.teile) {
    if (t.intro?.length) ids.push(rr482Clip(t.intro).id);
    for (const x of t.texts) if (x.spoken?.length) ids.push(rr482Clip(x.spoken).id);
  }
  return ids;
}

export function targetRows(clipOk: (id: string) => boolean): Rr482Row[] {
  return PACK_MOCKS.flatMap((r) => (["lesen", "hoeren"] as const).map((module) => {
    const payload = buildPackMock(r, module);
    const failed = module === "hoeren" ? clipIdsOf(payload).filter((id) => !clipOk(id)) : [];
    const items = payload.teile.reduce((n, t) => n + t.items.length, 0);
    return {
      id: packMockId(r, module), level: r.level, module: module === "lesen" ? "LESEN" : "HOEREN", taskType: module === "lesen" ? "LESEN_DETAIL" : "HOEREN_DETAIL",
      title: packMockTitle(r, module), prompt: `Übungstest ${r.n} (${r.mock}): ${payload.teile.length} Teile, ${items} items, every Teil in order. One point per item.`,
      payload, difficulty: "CORE", guidanceNote: null, timeLimitSeconds: packMockSeconds(r.level, module), topicTag: MT_TOPIC,
      active: failed.length === 0, failedClips: [...new Set(failed)],
    } satisfies Rr482Row;
  }));
}

export type LiveRow = { id: string; level: string; module: string; taskType: string; title: string; prompt: string; payload: unknown; topicTag: string; timeLimitSeconds: number; active: boolean };

export type Decision =
  | { kind: "create"; row: Rr482Row }
  | { kind: "already"; row: Rr482Row }
  | { kind: "blocked"; row: Rr482Row; reason: string };
export type FormatUpdate = { id: string; title: string; change: string; scoredAttempts?: number };

const norm = (s: string) => s.toLowerCase().replace(/[^a-zäöüß0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** the texts of a payload (reading texts, or Hören scripts), for the near-duplicate check */
function textsOf(p: unknown): string[] {
  const q = p as MtPayload;
  return (q?.teile ?? []).flatMap((t) => t.texts.map((x) => norm(x.body ?? ""))).filter((x) => x.length > 200);
}
/** share of the 8-word shingles of a found in b */
const SHINGLES = new Map<string, Set<string>>();
function shingles(s: string): Set<string> {
  let o = SHINGLES.get(s);
  if (o) return o;
  const w = s.split(" ");
  o = new Set<string>();
  for (let i = 0; i + 8 <= w.length; i++) o.add(w.slice(i, i + 8).join(" "));
  SHINGLES.set(s, o);
  return o;
}
export function overlap(a: string, b: string): number {
  const A = shingles(a), B = shingles(b);
  if (!A.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / A.size;
}
export const NEAR_DUP = 0.3;

export function decide(target: Rr482Row[], live: LiveRow[]): Decision[] {
  const byId = new Map(live.map((l) => [l.id, l]));
  const byTitle = new Map(live.map((l) => [`${l.level}::${l.taskType}::${l.title}`, l]));
  const liveTexts = live.filter((l) => !target.some((t) => t.id === l.id)).map((l) => ({ id: l.id, texts: textsOf(l.payload) }));
  return target.map((r) => {
    const l = byId.get(r.id);
    if (l) {
      const eq = l.level === r.level && l.module === r.module && l.taskType === r.taskType && l.title === r.title && l.prompt === r.prompt && l.topicTag === r.topicTag && l.timeLimitSeconds === r.timeLimitSeconds && l.active === r.active && sameJson(l.payload, r.payload);
      return eq ? { kind: "already", row: r } : { kind: "blocked", row: r, reason: "a row with this id is live but differs (needs the owner's GREEN)" };
    }
    const twin = byTitle.get(`${r.level}::${r.taskType}::${r.title}`);
    if (twin) return { kind: "blocked", row: r, reason: `"${r.title}" is already live as ${twin.id}` };
    for (const a of textsOf(r.payload)) for (const o of liveTexts) for (const b of o.texts) {
      const s = overlap(a, b);
      if (s >= NEAR_DUP) return { kind: "blocked", row: r, reason: `a text overlaps ${Math.round(s * 100)}% with live ${o.id}` };
    }
    return { kind: "create", row: r };
  });
}

/** the live Modelltests whose stored payload is not the official order / play count: UPDATEs that need the owner's GREEN (not run) */
export function formatUpdates(live: LiveRow[]): FormatUpdate[] {
  const out: FormatUpdate[] = [];
  for (const l of live) {
    if (l.topicTag !== MT_TOPIC || !isModelltest(l.payload)) continue;
    const fixed = officialOrder(l.payload);
    if (sameJson(fixed, l.payload)) continue;
    const before = l.payload.teile.map((t) => t.head.replace(/ · .*$/, "")), heads = l.payload.teile.map((t) => t.head), fh = fixed.teile.map((t) => t.head);
    const change = l.payload.module === "lesen" ? `Teil order → ${fixed.teile.map((t) => t.items[0]?.id.replace(/-\d+$/, "")).join(", ")} (was ${l.payload.teile.map((t) => t.items[0]?.id.replace(/-\d+$/, "")).join(", ")})` : heads.map((h, i) => (h !== fh[i] ? `${before[i]}: "${(h.match(/(einmal|zweimal) hören/i) ?? [""])[0]}" → "${(fh[i].match(/(einmal|zweimal) hören/i) ?? [""])[0]}"` : "")).filter(Boolean).join("; ");
    out.push({ id: l.id, title: l.title, change });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** active rows per level × module, before → after */
export function counts(live: LiveRow[], d: Decision[]) {
  const key = (r: { level: string; module: string }) => `${r.level} ${r.module}`;
  const before: Record<string, number> = {};
  for (const l of live) if (l.active) before[key(l)] = (before[key(l)] ?? 0) + 1;
  const after = { ...before };
  for (const x of d) if (x.kind === "create" && x.row.active) after[key(x.row)] = (after[key(x.row)] ?? 0) + 1;
  return { before, after };
}
