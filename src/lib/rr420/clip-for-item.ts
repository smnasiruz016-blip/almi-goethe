/**
 * RR-420 GZ-06 · which pre-rendered clip a Hören item (or one text of a Modelltest) plays. The clip is worked out from the item's
 * OWN script, the same way the clips were rendered, so a script that changed after rendering finds no clip (it is never served an
 * old one). A clip is served only when the manifest holds it AND its listen check passed.
 */
import { clipForLive, clipForText, clipUrl, liveKey, newKey, type Clip } from "./audio";
export { liveKey, newKey };
import { isModelltest } from "./format";
import manifest from "@/content/rr420-audio/manifest.json";
import { rr482Clip, rr482Served } from "@/lib/rr482/audio";

export type ManifestEntry = { file: string; sha256: string; bytes: number; durationSec: number; textSha256: string; voices: string[]; listen: { ok: boolean; recall: number } };
export const MANIFEST = manifest as unknown as Record<string, ManifestEntry>;


type ItemLike = { level: string; taskType: string; title: string; payload: unknown };

/** the clip an item plays (for a Modelltest: Teil `teil`, text `text`), or null when the item has no such script */
export function clipFor(item: ItemLike, teil?: number, text?: number): Clip | null {
  const p = item.payload;
  if (isModelltest(p)) {
    if (p.module !== "hoeren" || !teil || text === undefined) return null;
    const t = p.teile[teil - 1];
    const x = t?.texts[text];
    if (!t || !x) return null;
    return clipForText(x, t, newKey(p.level, p.test, teil, text));
  }
  const q = p as { audioScript?: unknown; speakers?: { role: string; voice: string }[] };
  if (typeof q?.audioScript !== "string" || !q.audioScript.trim()) return null;
  return clipForLive(q.audioScript, q.speakers ?? [], liveKey(item.level, item.taskType, item.title));
}

/**
 * RR-482 · a pack-mock text (or a Teil's spoken instruction when `intro`) is spoken with the pack's OWN voices: its URL, if that
 * clip passed its listen check. Returns undefined when the item is not a pack-mock text (then the RR-420 path decides).
 */
export function rr482UrlFor(item: ItemLike, teil?: number, text?: number, intro?: boolean): string | null | undefined {
  const p = item.payload;
  if (!isModelltest(p) || p.module !== "hoeren" || !teil) return undefined;
  const t = p.teile[teil - 1];
  if (!t) return undefined;
  if (intro) return t.intro?.length ? rr482Served(rr482Clip(t.intro)) : null;
  const x = text === undefined ? undefined : t.texts[text];
  if (!x?.spoken?.length) return undefined;
  return rr482Served(rr482Clip(x.spoken));
}

/** the URL of a CHECKED clip, or null (no clip, or its listen check failed) */
export function servedUrl(clip: Clip | null, m: Record<string, ManifestEntry> = MANIFEST): string | null {
  if (!clip) return null;
  const e = m[clip.id];
  return e && e.listen.ok ? clipUrl(clip.id) : null;
}
