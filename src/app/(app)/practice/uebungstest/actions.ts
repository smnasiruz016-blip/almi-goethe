"use server";

// RR-482 · a pack-mock Schreiben or Sprechen module is submitted here. Nothing is stored and no AI or paid service is called: the
// server checks that the learner has written (or spoken) first, and only then returns the pack's models. The models are not in
// the page before this call.

import { requireUser } from "@/lib/auth";
import { productiveBySlug, modelClip, type SpeakModel, type WriteModel } from "@/lib/rr482/pack-productive";
import { rr482Served } from "@/lib/rr482/audio";

export type MockResult =
  | { ok: true; write?: WriteModel[]; speak?: (Omit<SpeakModel, "lines"> & { audio: string | null })[] }
  | { ok: false; error: string };

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export async function submitMockModule(slug: string, module: "schreiben" | "sprechen", answers: string[], spoken: boolean): Promise<MockResult> {
  await requireUser();
  const p = productiveBySlug(String(slug));
  if (!p) return { ok: false, error: "This test does not exist." };
  const given = (Array.isArray(answers) ? answers : []).map((a) => String(a ?? "").slice(0, 8000));
  if (module === "schreiben") {
    if (given.every((a) => words(a) < 20)) return { ok: false, error: "Write at least one of the texts first (20 words or more): the models come after your attempt." };
    return { ok: true, write: p.schreiben.models };
  }
  if (!spoken && given.every((a) => !a.trim())) return { ok: false, error: "Speak your answers aloud (or write your notes) first, then tick the box." };
  return { ok: true, speak: p.sprechen.models.map((m) => ({ n: m.n, title: m.title, body: m.body, notes: m.notes, audio: rr482Served(modelClip(m)) })) };
}
