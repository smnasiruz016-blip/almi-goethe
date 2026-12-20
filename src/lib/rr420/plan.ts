/**
 * RR-420 · what the owner's write does, decided by pure functions (tested without a database).
 *   - 60 new GoetheItem rows, one per Modelltest module (stable ids rr420-<level>-t<n>-<lesen|hoeren>), topicTag "modelltest";
 *     a Hören test whose clips did not ALL pass the listen check is written INACTIVE and listed.
 *   - a live Hören item whose clip failed the listen check is made inactive (never deleted); its attempts stay.
 *   - nothing else is touched: no update of any other row, no delete, no table change.
 * A row already there and equal is left alone (a second run does nothing). A row that differs, or a twin under another id, is BLOCKED.
 */
import { allModelltests, buildModelltest, MT_SECONDS, MT_TOPIC, MODULE_DB, mtId, mtTaskType, mtTitle, type Level, type ModuleKey } from "./content";
import { clipForLive, clipForText, liveKey, newKey } from "./audio";
import { officialOrder } from "./modelltest";

export type TargetRow = {
  id: string;
  level: Level;
  module: "LESEN" | "HOEREN";
  taskType: "LESEN_DETAIL" | "HOEREN_DETAIL";
  title: string;
  prompt: string;
  payload: unknown;
  difficulty: "CORE";
  guidanceNote: null;
  timeLimitSeconds: number;
  topicTag: string;
  active: boolean;
  /** Hören: the clips of this test that failed the listen check (then the row is written inactive) */
  failedClips: string[];
};

export function targetRows(clipOk: (clipId: string) => boolean): TargetRow[] {
  return allModelltests().map(({ level, module, test }) => {
    // RR-482 round 2 (owner GREEN, 20 Dec 2026): the live rows were corrected to the official order / play count; the rows this
    // source builds are the same official form, so a re-run of the write finds them "already" there and can never bring the old form back.
    const payload = officialOrder(buildModelltest(level, module, test));
    const failed: string[] = [];
    if (module === "hoeren")
      payload.teile.forEach((t) => t.texts.forEach((x, xi) => {
        const c = clipForText(x, t, newKey(level, test.n, t.n, xi));
        if (!clipOk(c.id)) failed.push(c.id);
      }));
    const items = payload.teile.reduce((n, t) => n + t.items.length, 0);
    return {
      id: mtId(level, module, test.n), level, module: MODULE_DB[module], taskType: mtTaskType(module), title: mtTitle(level, module, test.n),
      prompt: `Full Modelltest: ${payload.teile.length} Teile, ${items} items, every Teil in order. One point per item.`,
      payload, difficulty: "CORE", guidanceNote: null, timeLimitSeconds: MT_SECONDS[level][module as ModuleKey], topicTag: MT_TOPIC,
      active: failed.length === 0, failedClips: failed,
    };
  });
}

export type LiveRow = { id: string; level: string; module: string; taskType: string; title: string; prompt: string; payload: unknown; topicTag: string; timeLimitSeconds: number; active: boolean };

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]));
  return v;
}
/** jsonb reorders keys: compare payloads by CONTENT */
export const sameJson = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export type Decision =
  | { kind: "create"; row: TargetRow }
  | { kind: "already"; row: TargetRow }
  | { kind: "blocked"; row: TargetRow; reason: string }
  | { kind: "deactivate"; live: LiveRow; clip: string }
  | { kind: "deactivated-already"; live: LiveRow; clip: string };

const k3 = (level: string, taskType: string, title: string) => `${level}::${taskType}::${title}`;

export function decide(target: TargetRow[], live: LiveRow[], clipOk: (clipId: string) => boolean): Decision[] {
  const byId = new Map(live.map((l) => [l.id, l]));
  const byKey = new Map(live.map((l) => [k3(l.level, l.taskType, l.title), l]));
  const out: Decision[] = [];
  for (const r of target) {
    const l = byId.get(r.id);
    if (l) {
      const eq = l.level === r.level && l.module === r.module && l.taskType === r.taskType && l.title === r.title && l.prompt === r.prompt && l.topicTag === r.topicTag && l.timeLimitSeconds === r.timeLimitSeconds && l.active === r.active && sameJson(l.payload, r.payload);
      out.push(eq ? { kind: "already", row: r } : { kind: "blocked", row: r, reason: "a row with this id is live but differs from the content (a corrected pack needs the owner's word)" });
      continue;
    }
    const twin = byKey.get(k3(r.level, r.taskType, r.title));
    if (twin) { out.push({ kind: "blocked", row: r, reason: `"${r.title}" is already live as ${twin.id}` }); continue; }
    out.push({ kind: "create", row: r });
  }
  // live Hören items (not Modelltests): a clip that failed the listen check makes its item inactive
  for (const l of live) {
    if (l.module !== "HOEREN" || l.topicTag === MT_TOPIC) continue;
    const p = l.payload as { audioScript?: string; speakers?: { role: string; voice: string }[] };
    if (typeof p?.audioScript !== "string") continue;
    const c = clipForLive(p.audioScript, p.speakers ?? [], liveKey(l.level, l.taskType, l.title));
    if (clipOk(c.id)) continue;
    out.push(l.active ? { kind: "deactivate", live: l, clip: c.id } : { kind: "deactivated-already", live: l, clip: c.id });
  }
  return out;
}

/** active rows per level × module, before → after the plan */
export function counts(live: LiveRow[], d: Decision[]) {
  const key = (r: { level: string; module: string }) => `${r.level} ${r.module}`;
  const before: Record<string, number> = {};
  for (const l of live) if (l.active) before[key(l)] = (before[key(l)] ?? 0) + 1;
  const after = { ...before };
  for (const x of d) {
    if (x.kind === "create" && x.row.active) after[key(x.row)] = (after[key(x.row)] ?? 0) + 1;
    if (x.kind === "deactivate") after[key(x.live)] = (after[key(x.live)] ?? 0) - 1;
  }
  return { before, after };
}
