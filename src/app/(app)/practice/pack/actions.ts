"use server";

// RR-420 GZ-04 · a pack task is submitted here. Nothing is stored and no AI or paid service is called: the server checks the input,
// and only then returns the unit's model answers (and, for an A1 form, the deterministic check of the five details). The model
// answers are not in the page before this call.

import { requireUser } from "@/lib/auth";
import { allPackUnits, formMatches, type Block } from "@/lib/rr420/packs";
import { MIN_PACK_WORDS, packAnswerReady } from "@/lib/rr452/pack-answer";

export type PackResult =
  | { ok: true; model: Block[]; form?: { given: string; solution: string; ok: boolean }[]; rewrite?: { n: string; word: string; given: string; solution: string; note: string }[] }
  | { ok: false; error: string };

const UNITS = new Map(allPackUnits().map((u) => [u.id, u]));

export async function submitPack(unitId: string, _prev: PackResult | null, form: FormData): Promise<PackResult> {
  await requireUser();
  const u = UNITS.get(unitId);
  if (!u) return { ok: false, error: "This task does not exist." };
  const text = (k: string) => String(form.get(k) ?? "").slice(0, 6000);
  if (u.kind === "form") {
    const given = u.solution!.map((_, i) => text(`f${i}`).slice(0, 200));
    if (given.every((g) => !g.trim())) return { ok: false, error: "Fill in at least one detail first." };
    return { ok: true, model: u.model, form: u.solution!.map((s, i) => ({ given: given[i], solution: s, ok: formMatches(given[i], s) })) };
  }
  if (u.kind === "rewrite") {
    const given = u.rewrite!.map((_, i) => text(`r${i}`).slice(0, 600));
    if (given.every((g) => !g.trim())) return { ok: false, error: "Write at least one rewrite first." };
    return { ok: true, model: u.model, rewrite: u.rewrite!.map((r, i) => ({ ...r, given: given[i] })) };
  }
  if (u.module === "schreiben" && !packAnswerReady(text("answer"))) return { ok: false, error: `Write your answer first (at least ${MIN_PACK_WORDS} words): the model answers come after your attempt.` };
  if (u.module === "sprechen" && !text("answer").trim() && form.get("spoken") !== "yes") return { ok: false, error: "Speak your answer aloud (or write your notes) first, then tick the box." };
  return { ok: true, model: u.model };
}
