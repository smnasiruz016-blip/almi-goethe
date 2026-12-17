/**
 * RR-452 · which pre-rendered clips an exam Hörverstehen item plays. The parts are worked out from the item's OWN script
 * (src/lib/rr452/exam-audio.ts), the same way the clips were rendered, so a script changed after rendering finds no clip and
 * is never served an old one. A part is served only when the manifest holds its clip AND the clip passed the listen check;
 * if any part has no checked clip the item gets no audio at all (the runner then shows the text and says so), never half.
 */
import { examClipUrl, examParts } from "./exam-audio";
import manifest from "@/content/rr452-exam-audio/manifest.json";

export type ExamManifestEntry = { file: string; sha256: string; bytes: number; durationSec: number; listen: { ok: boolean; recall: number } };
export const EXAM_MANIFEST = manifest as unknown as Record<string, ExamManifestEntry>;
export type ServedPart = { label: string | null; url: string; durationSec: number };

export function servedExamAudio(
  item: { exam: string; taskType: string; title: string; payload: unknown },
  m: Record<string, ExamManifestEntry> = EXAM_MANIFEST,
): ServedPart[] | null {
  let parts;
  try {
    parts = examParts(item);
  } catch {
    return null;
  }
  if (!parts.length) return null;
  const out: ServedPart[] = [];
  for (const p of parts) {
    const e = m[p.id];
    if (!e || !e.listen.ok) return null;
    out.push({ label: p.label, url: examClipUrl(p.id), durationSec: e.durationSec });
  }
  return out;
}
