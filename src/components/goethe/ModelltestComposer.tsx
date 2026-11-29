"use client";

// RR-420 · one whole Modelltest (Lesen or Hören), every Teil in order, in its official shape. The server sends a SANITIZED payload:
// no key, no WARUM, no Hören script. Each Hören text has its own pre-rendered clip (free Edge de-DE voices), fetched from the audio
// route and played as often as that Teil allows in the exam (its heading says "einmal" or "zweimal"). Answers post as
// { answers: { "t1-1": "a", … } } to the same submit route as every other objective task.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientItem, ClientModelltest, ClientTeil } from "@/lib/rr420/modelltest";

const BOX = "rounded-2xl border border-almi-bg-peach bg-almi-paper p-4 sm:p-5";
const RF_LABEL: Record<string, string> = { R: "richtig", F: "falsch" };

function Audio1({ attemptId, teil, text, plays }: { attemptId: string; teil: number; text: number; plays: number }) {
  const [left, setLeft] = useState(plays);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);
  async function play() {
    if (left <= 0 || state === "playing" || state === "loading") return;
    setState("loading");
    try {
      if (!urlRef.current) {
        const res = await fetch(`/api/goethe/audio/${attemptId}?teil=${teil}&text=${text}`);
        if (!res.ok) throw new Error("audio");
        urlRef.current = URL.createObjectURL(await res.blob());
      }
      const a = new Audio(urlRef.current);
      a.onended = () => setState("idle");
      a.onerror = () => setState("error");
      await a.play();
      setLeft((n) => n - 1);
      setState("playing");
    } catch {
      setState("error");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-almi-teal/30 bg-almi-teal/5 px-3 py-2">
      <button
        type="button"
        onClick={play}
        disabled={left <= 0 || state === "playing" || state === "loading"}
        data-testid={`play-${teil}-${text}`}
        className="inline-flex min-h-[40px] items-center rounded-full bg-almi-teal px-4 text-sm font-semibold text-white disabled:opacity-50"
      >
        {state === "loading" ? "Loading…" : state === "playing" ? "Playing…" : "▶ Play"}
      </button>
      <span className="text-xs text-almi-text-muted">
        {left > 0 ? `${left} of ${plays} play${plays > 1 ? "s" : ""} left` : "No plays left"} · in the exam you hear this text {plays === 1 ? "once" : "twice"}
      </span>
      {state === "error" && <span className="text-xs text-almi-coral-text">Audio could not load. Try again.</span>}
    </div>
  );
}

function Field({ item, letters, value, onChange }: { item: ClientItem; letters: string[]; value: string; onChange: (v: string) => void }) {
  const radios = (opts: { id: string; text: string }[]) => (
    <div className="mt-2 flex flex-col gap-1.5">
      {opts.map((o) => (
        <label key={o.id} className="flex items-start gap-2 text-sm text-almi-text">
          <input type="radio" name={item.id} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} className="mt-1" />
          <span>{item.kind === "MC" ? <><span className="font-semibold">{o.id})</span> {o.text}</> : o.text}</span>
        </label>
      ))}
    </div>
  );
  return (
    <div className="rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-3" data-item={item.id}>
      <p className="text-sm font-medium text-almi-ink" lang="de">{item.stem}</p>
      {item.kind === "MC" && radios(item.options ?? [])}
      {item.kind === "RF" && radios([{ id: "R", text: RF_LABEL.R }, { id: "F", text: RF_LABEL.F }])}
      {item.kind === "JN" && radios([{ id: "Ja", text: "Ja" }, { id: "Nein", text: "Nein" }])}
      {item.kind === "MATCH" && (
        <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-2 min-h-[40px] rounded-lg border border-almi-bg-peach bg-almi-paper px-3 text-sm" aria-label={`Answer for ${item.stem}`}>
          <option value="">Choose a letter</option>
          {letters.map((l) => (
            <option key={l} value={l}>{l === "x" ? "x (no ad fits)" : l}</option>
          ))}
        </select>
      )}
    </div>
  );
}

function Teil({ t, attemptId, hoeren, answers, set }: { t: ClientTeil; attemptId: string; hoeren: boolean; answers: Record<string, string>; set: (id: string, v: string) => void }) {
  // a Teil with a list to choose from (ads, sentences, comments) shows the texts, then the list, then every item; otherwise each
  // text is followed by its own items (e.g. A1 Hören Teil 1: six short texts, one question each)
  const listFirst = t.ads.length > 0 || t.opinions.length > 0;
  const itemsFor = (i: number) => (listFirst ? [] : t.items.filter((it) => it.text === i));
  const loose = listFirst ? t.items : t.items.filter((it) => it.text < 0 || it.text >= t.texts.length);
  const fields = (list: ClientItem[]) => list.map((it) => <Field key={it.id} item={it} letters={t.letters} value={answers[it.id] ?? ""} onChange={(v) => set(it.id, v)} />);
  return (
    <section className={BOX} aria-labelledby={`teil-${t.n}`} data-teil={t.n}>
      <h2 id={`teil-${t.n}`} className="text-base font-semibold text-almi-ink" lang="de">{t.head}</h2>
      {t.thema && <p className="mt-2 text-sm text-almi-text" lang="de">{t.thema}</p>}
      {t.anweisung && <p className="mt-2 text-sm italic text-almi-text" lang="de">{t.anweisung}</p>}
      {t.frage && <p className="mt-2 text-sm font-semibold text-almi-ink" lang="de">{t.frage}</p>}
      {t.personen && <p className="mt-2 text-xs text-almi-text-muted" lang="de">{t.personen.split("|").map((s) => s.trim()).join(" · ")}</p>}
      <div className="mt-4 space-y-4">
        {t.texts.map((x, i) => (
          <div key={i} className="space-y-3">
            <div className="rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-3">
              <p className="text-sm font-semibold text-almi-ink" lang="de">{x.id && !x.title.startsWith(`${x.id.toUpperCase()}:`) ? `${x.id}) ` : ""}{x.title}</p>
              {hoeren ? (
                <div className="mt-2"><Audio1 attemptId={attemptId} teil={t.n} text={i} plays={t.plays} /></div>
              ) : (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-almi-ink" lang="de">{x.body}</p>
              )}
            </div>
            {fields(itemsFor(i))}
          </div>
        ))}
        {t.ads.length > 0 && (
          <ul className="space-y-2">
            {t.ads.map((a) => (
              <li key={a.id} className="rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-2 text-sm text-almi-ink" lang="de"><span className="font-semibold">{a.id})</span> {a.text}</li>
            ))}
          </ul>
        )}
        {t.opinions.length > 0 && (
          <ol className="space-y-2">
            {t.opinions.map((o) => (
              <li key={o.n} className="rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-2 text-sm text-almi-ink" lang="de"><span className="font-semibold">{o.n}. {o.who}:</span> {o.text}</li>
            ))}
          </ol>
        )}
        {fields(loose)}
      </div>
    </section>
  );
}

export function ModelltestComposer({ attemptId, payload }: { attemptId: string; payload: ClientModelltest }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useState(() => Date.now())[0];
  const total = payload.teile.reduce((n, t) => n + t.items.length, 0);
  const done = Object.values(answers).filter(Boolean).length;
  const set = (id: string, v: string) => setAnswers((a) => ({ ...a, [id]: v }));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/goethe/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, response: { answers }, timeSpentSeconds: Math.round((Date.now() - startedAt) / 1000) }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { setError(data.error ?? "Something went wrong. Try again."); setBusy(false); return; }
      router.refresh();
    } catch {
      setError("Network error. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" data-testid="modelltest">
      <p className="text-sm text-almi-text">
        {payload.teile.length} Teile · {total} items · one point per item. Your answers are checked after you submit; then you see the
        right answer and why.
      </p>
      {payload.teile.map((t) => (
        <Teil key={t.n} t={t} attemptId={attemptId} hoeren={payload.module === "hoeren"} answers={answers} set={set} />
      ))}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border border-almi-bg-peach bg-almi-paper/95 p-4 backdrop-blur">
        <button type="button" onClick={submit} disabled={busy} data-testid="submit-modelltest" className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-almi-coral px-6 py-3 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-60">
          {busy ? "Checking…" : "Submit answers"}
        </button>
        <span className="text-sm text-almi-text-muted">{done} of {total} answered</span>
        {error && <span className="text-sm text-almi-coral-text">{error}</span>}
      </div>
    </div>
  );
}
