"use client";

// RR-482 gap 5/7 · Schreiben and Sprechen of a pack mock. Schreiben: the module's official time runs from the first opening (kept on
// this device, so a reload does not reset it), every text is kept on this device, the German keys are on screen, and the module
// ends at zero. Sprechen: the preparation timer, the task cards, a recorder that stays on this device (nothing is uploaded), and,
// after the learner has spoken, the pack's model conversations as pre-rendered audio. Models come from the server only after submit.
import { useEffect, useRef, useState } from "react";
import { submitMockModule, type MockResult } from "@/app/(app)/practice/uebungstest/actions";
import { UmlautKeys } from "./UmlautKeys";
import { useModuleClock, fmtClock, deviceStart, savedAnswers, saveAnswers, clearAnswers } from "./module-clock";
import type { SpeakTeil, WriteTask } from "@/lib/rr482/pack-productive";

const wc = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const DELIBERATE = "Pass-level model: it contains the pack's deliberate mistakes, left as they are on purpose, so you can see what still passes. Do not copy them.";

function Clock({ left, label }: { left: number | null; label: string }) {
  if (left === null) return null;
  return (
    <div className="sticky top-0 z-10 flex items-center justify-between rounded-xl border border-almi-bg-peach bg-almi-paper/95 px-4 py-2 backdrop-blur" data-testid="module-clock">
      <span className="text-xs text-almi-text-muted">{label}</span>
      <span className={`font-mono text-lg font-semibold ${left < 300 ? "text-almi-coral-text" : "text-almi-ink"}`}>{fmtClock(left)}</span>
    </div>
  );
}

function WriteBox({ t, value, onChange, locked }: { t: WriteTask; value: string; onChange: (v: string) => void; locked: boolean }) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  return (
    <section className="space-y-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-testid={`task-${t.n}`}>
      <h2 className="text-base font-semibold text-almi-ink" lang="de">Aufgabe {t.n} · {t.kind}</h2>
      <p className="text-xs text-almi-text-muted" lang="de">{t.words}{t.minutes ? ` · empfohlen ${t.minutes} Minuten` : ""}{t.points ? ` · ${t.points} Punkte` : ""}</p>
      <p className="text-sm text-almi-ink" lang="de">{t.situation}</p>
      {t.anweisung && <p className="text-sm text-almi-text" lang="de">{t.anweisung}</p>}
      {t.punkte.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-almi-ink" lang="de">{t.punkte.map((p) => <li key={p}>{p}</li>)}</ul>}
      {t.hinweis && <p className="text-sm italic text-almi-text" lang="de">{t.hinweis}</p>}
      <UmlautKeys target={ref} onChange={onChange} />
      <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} disabled={locked} rows={10} lang="de" spellCheck={false}
        className="w-full rounded-xl border border-almi-ink/15 bg-almi-bg p-3 text-sm text-almi-ink disabled:opacity-70" aria-label={`Ihr Text für Aufgabe ${t.n}`} />
      <p className="text-xs text-almi-text-muted">{wc(value)} words</p>
    </section>
  );
}

function Recorder({ n }: { n: number }) {
  const [state, setState] = useState<"idle" | "rec" | "done" | "error">("idle");
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setUrl(URL.createObjectURL(new Blob(chunks, { type: r.mimeType }))); setState("done"); };
      r.start();
      rec.current = r;
      setState("rec");
    } catch {
      setState("error");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid={`recorder-${n}`}>
      {state !== "rec" ? (
        <button type="button" onClick={start} className="inline-flex min-h-[40px] items-center rounded-full border border-almi-coral/50 px-4 text-sm font-semibold text-almi-ink">● Record yourself</button>
      ) : (
        <button type="button" onClick={() => rec.current?.stop()} className="inline-flex min-h-[40px] items-center rounded-full bg-almi-coral px-4 text-sm font-semibold text-almi-ink">■ Stop</button>
      )}
      {url && <audio controls src={url} className="h-10" />}
      {state === "error" && <span className="text-xs text-almi-coral-text">The microphone is not available in this browser.</span>}
      <span className="text-xs text-almi-text-muted">Stays on this device; nothing is uploaded.</span>
    </div>
  );
}

function SpeakCard({ t }: { t: SpeakTeil }) {
  return (
    <section className="space-y-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-testid={`teil-${t.n}`}>
      <h2 className="text-base font-semibold text-almi-ink" lang="de">Teil {t.n} · {t.title}</h2>
      <p className="text-xs text-almi-text-muted" lang="de">{t.time ? `${t.time}` : ""}{t.points ? ` · ${t.points} Punkte` : ""}</p>
      {t.situation && <p className="text-sm text-almi-ink" lang="de">{t.situation}</p>}
      {t.anweisung && <p className="text-sm text-almi-text" lang="de">{t.anweisung}</p>}
      {t.frage && <p className="text-sm font-semibold text-almi-ink" lang="de">{t.frage}</p>}
      {t.punkte && <ul className="list-disc space-y-1 pl-5 text-sm text-almi-ink" lang="de">{t.punkte.map((p) => <li key={p}>{p}</li>)}</ul>}
      {t.themen?.map((th) => (
        <div key={th.id} className="rounded-xl border border-almi-ink/10 p-3" lang="de">
          <p className="text-sm font-semibold text-almi-ink">Thema {th.id}: {th.title}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-almi-text">{th.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      ))}
      <Recorder n={t.n} />
    </section>
  );
}

export function MockProductive({ slug, module, minutes, tasks, teile, prepMinutes }: { slug: string; module: "schreiben" | "sprechen"; minutes: number; tasks?: WriteTask[]; teile?: SpeakTeil[]; prepMinutes?: number }) {
  const key = `${slug}-${module}`;
  const [deadline, setDeadline] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [spoken, setSpoken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<MockResult | null>(null);
  const timed = module === "schreiben" ? minutes : prepMinutes ?? 0;
  useEffect(() => { setDeadline(deviceStart(key) + timed * 60_000); setAnswers(savedAnswers(key)); }, [key, timed]);
  const clock = useModuleClock(deadline);
  const ended = clock.reachedZero;
  const set = (k: string, v: string) => setAnswers((a) => { const n = { ...a, [k]: v }; saveAnswers(key, n); return n; });
  const list = module === "schreiben" ? (tasks ?? []).map((t) => answers[`t${t.n}`] ?? "") : (teile ?? []).map((t) => answers[`t${t.n}`] ?? "");

  async function submit() {
    setBusy(true);
    const r = await submitMockModule(slug, module, list, spoken);
    setResult(r);
    setBusy(false);
  }
  function restart() {
    deviceStart(key, true);
    clearAnswers(key);
    setAnswers({});
    setResult(null);
    setDeadline(deviceStart(key) + timed * 60_000);
  }

  return (
    <div className="space-y-5">
      {!result?.ok && (
        <Clock left={clock.left} label={module === "schreiben" ? `Time left in Schreiben (the official ${minutes} minutes)` : `Preparation time (${prepMinutes} minutes, as in the exam)`} />
      )}
      {module === "schreiben" && ended && !result?.ok && (
        <p className="rounded-xl bg-almi-coral/10 px-4 py-2 text-sm text-almi-ink" data-testid="time-up">Time is up: in the exam, Schreiben ends now. Submit what you have written to see the models.</p>
      )}
      {module === "sprechen" && ended && !result?.ok && (
        <p className="rounded-xl bg-almi-teal/10 px-4 py-2 text-sm text-almi-ink">Preparation time is over: in the exam, the conversation starts now. Speak each Teil aloud and record yourself.</p>
      )}
      {module === "schreiben"
        ? (tasks ?? []).map((t) => <WriteBox key={t.n} t={t} value={answers[`t${t.n}`] ?? ""} onChange={(v) => set(`t${t.n}`, v)} locked={ended || !!result?.ok} />)
        : (teile ?? []).map((t) => (
            <div key={t.n} className="space-y-2">
              <SpeakCard t={t} />
              <textarea value={answers[`t${t.n}`] ?? ""} onChange={(e) => set(`t${t.n}`, e.target.value)} rows={3} lang="de" placeholder="Your notes (optional)" className="w-full rounded-xl border border-almi-ink/15 bg-almi-bg p-3 text-sm" />
            </div>
          ))}
      {!result?.ok && (
        <div className="space-y-3">
          {module === "sprechen" && (
            <label className="flex items-center gap-2 text-sm text-almi-ink">
              <input type="checkbox" checked={spoken} onChange={(e) => setSpoken(e.target.checked)} /> I have spoken every Teil aloud
            </label>
          )}
          <button type="button" onClick={submit} disabled={busy} data-testid="submit-module" className="inline-flex min-h-[44px] items-center rounded-full bg-almi-coral px-5 text-sm font-semibold text-almi-ink disabled:opacity-50">
            {busy ? "Checking…" : module === "schreiben" ? "Submit and see the models" : "Done: show the model conversations"}
          </button>
          {result && !result.ok && <p className="text-sm text-almi-coral-text">{result.error}</p>}
        </div>
      )}
      {result?.ok && result.write && (
        <div className="space-y-5" data-testid="models">
          {result.write.map((m) => (
            <section key={m.n} className="space-y-3 rounded-2xl border border-almi-teal/30 bg-almi-paper p-5">
              <h2 className="text-base font-semibold text-almi-ink">Aufgabe {m.n} · the pack&apos;s models (AlmiGoethe estimates)</h2>
              <h3 className="text-sm font-semibold text-almi-ink">Full-points model</h3>
              <p className="whitespace-pre-line text-sm text-almi-ink" lang="de">{m.full.text}</p>
              {m.full.notes && <p className="text-xs text-almi-text" lang="de">{m.full.notes}</p>}
              <h3 className="text-sm font-semibold text-almi-ink">Pass-level model</h3>
              <p className="rounded-lg bg-almi-coral/10 px-3 py-2 text-xs text-almi-ink" data-testid="deliberate-errors">{DELIBERATE}</p>
              <p className="whitespace-pre-line text-sm text-almi-ink" lang="de">{m.pass.text}</p>
              {m.pass.notes && <p className="text-xs text-almi-text" lang="de">{m.pass.notes}</p>}
              {m.pass.estimate && <p className="text-xs text-almi-text-muted" lang="de">{m.pass.estimate}</p>}
              {m.pass.mistakes && m.pass.mistakes.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-almi-text" lang="de">{m.pass.mistakes.map((x) => <li key={x.original}>„{x.original}“ → {x.korrektur} ({x.typ})</li>)}</ul>
              )}
            </section>
          ))}
        </div>
      )}
      {result?.ok && result.speak && (
        <div className="space-y-5" data-testid="models">
          {result.speak.map((m) => (
            <section key={m.title} className="space-y-2 rounded-2xl border border-almi-teal/30 bg-almi-paper p-5">
              <h2 className="text-base font-semibold text-almi-ink" lang="de">{m.title}</h2>
              {m.audio ? <audio controls preload="none" src={m.audio} className="w-full" /> : <p className="text-xs text-almi-text-muted">Audio for this model is not available yet; read it below.</p>}
              <p className="whitespace-pre-line text-sm text-almi-ink" lang="de">{m.body}</p>
              {m.notes && <p className="text-xs text-almi-text" lang="de">{m.notes}</p>}
            </section>
          ))}
          <p className="text-xs text-almi-text-muted">Model voices are computer-generated, pre-rendered German voices.</p>
        </div>
      )}
      <button type="button" onClick={restart} className="text-sm font-semibold text-almi-coral-text underline" data-testid="start-new">Start this module again (clears the timer and your text on this device)</button>
    </div>
  );
}
