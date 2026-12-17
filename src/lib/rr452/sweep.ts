// RR-452 · THE LEARNER'S SWEEP (the same functions as AlmiFrench / AlmiSpanish RR-450).
// Before: every draw was a fresh Math.random() over the pool (src/lib/goethe/session.ts, src/lib/exams/pick.ts). Nothing
// remembered what a learner had already had, so a learner could meet the same item again and again while others never
// came. Now every learner has their own order of each pool (a seeded shuffle keyed by learner + pool: varied between
// learners, stable for one); the picker serves the first item of that order not yet served in the learner's current round,
// and "Next item" / "Next set" moves on from the item on screen. A round ends when every item of the pool has been served,
// then a new round starts. Every item of every pool is reached. Pure functions, so the gate proves the code that ships.

/** FNV-1a 32-bit. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The learner's own order of a pool: sorted ids, then a seeded Fisher–Yates shuffle (mulberry32). */
export function learnerOrder(ids: readonly string[], seedKey: string): string[] {
  const out = [...ids].sort();
  let a = hashSeed(seedKey);
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The pool ids served in the learner's CURRENT round, from their earlier attempts (oldest first). A round ends when every
 *  pool id has been served; ids no longer in the pool are ignored. */
export function seenThisRound(pool: readonly string[], history: readonly string[]): Set<string> {
  const inPool = new Set(pool);
  let seen = new Set<string>();
  for (const id of history) {
    if (!inPool.has(id)) continue;
    seen.add(id);
    if (seen.size === inPool.size) seen = new Set();
  }
  return seen;
}

/** The item to serve: with no `after`, the first in the learner's order not served this round; with `after` (the item on
 *  screen when the learner pressed "Next item"), the first unserved item FOLLOWING it in the order, wrapping round, so
 *  pressing "Next item" again and again walks the whole order. `prefer` (optional) picks, among unserved items, the first
 *  one it accepts (the practice set's adaptive difficulty), falling back to any unserved item; `exclude` holds items this
 *  session already has. Falls back to the next item at all when every other item is served. null only for an empty pool. */
export function nextAfter(
  order: readonly string[],
  seenRound: ReadonlySet<string>,
  after?: string | null,
  opts: { prefer?: (id: string) => boolean; exclude?: ReadonlySet<string> } = {},
): string | null {
  if (order.length === 0) return null;
  const i = after ? order.indexOf(after) : -1;
  const ring = i < 0 ? [...order] : [...order.slice(i + 1), ...order.slice(0, i + 1)];
  const ok = (id: string) => (id !== after || order.length === 1) && !opts.exclude?.has(id);
  const fresh = ring.filter((id) => !seenRound.has(id) && ok(id));
  return (opts.prefer && fresh.find(opts.prefer)) ?? fresh[0] ?? ring.find(ok) ?? ring.find((id) => id !== after) ?? ring[0];
}

export const sweepKey = (userId: string, ...pool: string[]) => [userId, ...pool].join("|");
