"use client";

// RR-420 GZ-04 · the learner's side of a pack task: write the text (Schreiben), fill in the form (A1 Teil 1), rewrite the ten
// passages (C2 Teil 1) or speak and take notes (Sprechen); then submit. Only the server action's answer holds the model answers.

import { useActionState } from "react";
import { submitPack, type PackResult } from "@/app/(app)/practice/pack/actions";
import { PackMarkdown } from "@/components/goethe/PackMarkdown";
import { countWords } from "@/lib/rr452/words";
import { MIN_PACK_WORDS } from "@/lib/rr452/pack-answer";

const FIELD = "w-full rounded-lg border border-almi-bg-peach bg-almi-paper px-3 py-2 text-sm text-almi-ink";

export function PackTaskForm(props: {
  unitId: string;
  kind: "write" | "form" | "rewrite" | "speak";
  formCount?: number;
  rewrite?: { n: string; word: string }[];
  modelLabel: string;
  formLine?: string;
}) {
  const [state, action, pending] = useActionState<PackResult | null, FormData>(submitPack.bind(null, props.unitId), null);
  const done = state?.ok ? state : null;
  const words = countWords; // RR-452: the one shared rule
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-3" data-testid="pack-form">
        {props.kind === "write" && (
          <label className="block text-sm text-almi-text">
            Your text (at least {MIN_PACK_WORDS} words before the model answers)
            <textarea name="answer" rows={10} required className={`mt-1 ${FIELD}`} lang="de" disabled={!!done} onInput={(e) => { const el = e.currentTarget.nextElementSibling; if (el) el.textContent = `${words(e.currentTarget.value)} words`; }} />
            <span className="text-xs text-almi-text-muted">0 words</span>
          </label>
        )}
        {props.kind === "speak" && (
          <>
            <label className="block text-sm text-almi-text">
              Your notes (optional)
              <textarea name="answer" rows={5} className={`mt-1 ${FIELD}`} lang="de" disabled={!!done} />
            </label>
            <label className="flex items-center gap-2 text-sm text-almi-text">
              <input type="checkbox" name="spoken" value="yes" disabled={!!done} /> I have spoken my answer aloud
            </label>
          </>
        )}
        {props.kind === "form" &&
          Array.from({ length: props.formCount ?? 5 }, (_, i) => (
            <label key={i} className="flex items-center gap-3 text-sm text-almi-text">
              <span className="w-8 font-semibold">({i + 1})</span>
              <input name={`f${i}`} className={FIELD} lang="de" disabled={!!done} />
            </label>
          ))}
        {props.kind === "rewrite" &&
          (props.rewrite ?? []).map((r, i) => (
            <label key={i} className="block text-sm text-almi-text">
              ({r.n}) with the word <strong lang="de">{r.word}</strong>
              <input name={`r${i}`} className={`mt-1 ${FIELD}`} lang="de" disabled={!!done} />
            </label>
          ))}
        {!done && (
          <button type="submit" disabled={pending} data-testid="submit-pack" className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-almi-coral px-6 py-3 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-60">
            {pending ? "Submitting…" : "Submit and see the model answers"}
          </button>
        )}
        {state && !state.ok && <p className="text-sm text-almi-coral-text">{state.error}</p>}
      </form>

      {done && (
        <section className="space-y-4 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-testid="pack-model">
          <p className="rounded-lg bg-almi-accent/10 px-3 py-2 text-xs font-semibold text-almi-ink">{props.modelLabel}</p>
          {done.form && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-almi-text-muted">Your form · {done.form.filter((f) => f.ok).length} of {done.form.length} match</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {done.form.map((f, i) => (
                  <li key={i} className={f.ok ? "text-almi-teal-text" : "text-almi-coral-text"} lang="de">
                    ({i + 1}) {f.ok ? "✓" : "✗"} {f.given || "—"} · solution: <span className="text-almi-ink">{f.solution}</span>
                  </li>
                ))}
              </ul>
              {props.formLine && <p className="mt-1 text-xs text-almi-text-muted">{props.formLine}</p>}
            </div>
          )}
          {done.rewrite && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-almi-text-muted">Your rewrites and the solution</h3>
              <ul className="mt-2 space-y-2 text-sm" lang="de">
                {done.rewrite.map((r) => (
                  <li key={r.n} className="rounded-lg border border-almi-bg-peach px-3 py-2">
                    <p>({r.n}) <strong>{r.word}</strong> · yours: {r.given || "—"}</p>
                    <p>Lösung: {r.solution}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <PackMarkdown blocks={done.model} />
        </section>
      )}
    </div>
  );
}
