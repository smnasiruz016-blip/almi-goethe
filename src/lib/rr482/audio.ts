/**
 * RR-482 · the pre-rendered clips of the pack mocks: each Hören text with the pack's OWN speakers and free Edge voices (de-DE,
 * de-AT, de-CH), and each Hören Teil's spoken instruction. Rendered ONCE at RR482_RATE (about 7 % slower; the packs' Hören runs
 * short), listen-checked offline, served as static files. No runtime TTS, no paid API.
 *
 * A clip's id is the sha256 of ("rr482", rate, every voice + text), so a changed script or voice never gets an old clip.
 * Pure (no file access): the manifest is passed in or imported.
 */
import { createHash } from "node:crypto";
import manifest from "@/content/rr482-audio/manifest.json";
/** the narrator voice of the spoken instructions, and the slower rate every RR-482 clip is rendered at (the packs’ Hören runs short) */
export const NARRATOR = "de-DE-KatjaNeural";
export const RR482_RATE = "-7%";
export type SpokenLine = { voice: string; text: string };

export type Rr482Clip = { id: string; lines: SpokenLine[]; rate: string };
export type Rr482ManifestEntry = { file: string; sha256: string; bytes: number; durationSec: number; voices: string[]; listen: { ok: boolean; recall: number } };
export const RR482_MANIFEST = manifest as unknown as Record<string, Rr482ManifestEntry>;

export function rr482Clip(lines: SpokenLine[], rate = RR482_RATE): Rr482Clip {
  const id = createHash("sha256").update(JSON.stringify(["rr482", rate, lines.map((l) => [l.voice, l.text])])).digest("hex").slice(0, 24);
  return { id, lines, rate };
}

export const rr482ClipUrl = (id: string) => `/audio/rr482/${id}.mp3`;

/** the URL of a CHECKED clip, or null */
export function rr482Served(clip: Rr482Clip | null, m: Record<string, Rr482ManifestEntry> = RR482_MANIFEST): string | null {
  if (!clip) return null;
  const e = m[clip.id];
  return e && e.listen.ok ? rr482ClipUrl(clip.id) : null;
}

/** every Edge voice an RR-482 clip may use; the render confirms each name against the service's own voice list */
export const RR482_VOICES = [
  "de-DE-KatjaNeural", "de-DE-AmalaNeural", "de-DE-ConradNeural", "de-DE-KillianNeural", "de-DE-FlorianMultilingualNeural",
  "de-DE-SeraphinaMultilingualNeural", "de-AT-IngridNeural", "de-AT-JonasNeural", "de-CH-JanNeural", "de-CH-LeniNeural",
] as const;
