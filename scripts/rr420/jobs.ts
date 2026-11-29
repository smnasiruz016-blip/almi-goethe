// RR-420 GZ-06 · every Hören clip the product needs: the 270 texts of the 30 new Hören Modelltests, and the 96 live Hören items of
// scripts/seed/hoeren.ts (which used paid on-demand OpenAI TTS until RR-420). Pure: builds the list; writes nothing.
import { join } from "node:path";
import { allModelltests } from "../../src/lib/rr420/content";
import { clipForLive, clipForText, liveKey, newKey, type Clip } from "../../src/lib/rr420/audio";
import { ITEMS as LIVE_HOEREN } from "../seed/hoeren";

export const ROOT = process.cwd();
export const AUDIO_DIR = join(ROOT, "public", "audio", "goethe");
export const WORK = join(ROOT, "scripts", "rr420", "_work");

export type Job = { key: string; source: "new" | "live"; clip: Clip; file: string };


export function audioJobs(): Job[] {
  const jobs: Job[] = [];
  for (const r of allModelltests()) {
    if (r.module !== "hoeren") continue;
    r.test.modules.hoeren.teile.forEach((t, ti) =>
      t.texts.forEach((x, xi) => {
        const key = newKey(r.level, r.test.n, ti + 1, xi);
        const clip = clipForText(x, t, key);
        jobs.push({ key, source: "new", clip, file: join(AUDIO_DIR, `${clip.id}.mp3`) });
      }),
    );
  }
  for (const it of LIVE_HOEREN) {
    const p = it.payload as { audioScript: string; speakers?: { role: string; voice: string }[] };
    const key = liveKey(String(it.level), String(it.taskType), it.title);
    const clip = clipForLive(p.audioScript, p.speakers ?? [], key);
    jobs.push({ key, source: "live", clip, file: join(AUDIO_DIR, `${clip.id}.mp3`) });
  }
  return jobs;
}
