"use client";

// RR-482 round 2 · the 33-question Einbürgerungstest (30 general + 3 Land questions, 60 minutes, as in the official test). Answers can be
// changed until submit and are kept on this device if the page reloads; when the time is up the test is scored with what is answered.
// After submit: the score, the two pass lines (17 for naturalisation, 15 for the course certificate) and the review, wrong answers first.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { submitEinbTest } from "@/app/(app)/einbuergerungstest/actions";
import type { ClientQ, TestResult } from "@/lib/rr482b/serve";
import { deviceStart, fmtClock, saveAnswers, savedAnswers, useModuleClock, clearAnswers } from "@/components/rr482/module-clock";
import { KatalogQuestion } from "./KatalogQuestion";
import { addWrong } from "./wrong-list";

export function KatalogTest({ land, landName, set, questions, minutes, passMark, courseMark }: { land: string; landName: string; set: string; questions: ClientQ[]; minutes: number; passMark: number; courseMark: number }) {
  const key = `einb:${land}:${set}`;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [deadline, setDeadline] = useState<number | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const sent = useRef(false);
  useEffect(() => {
    setAnswers(savedAnswers(key));
    setDeadline(deviceStart(key) + minutes * 60_000);
  }, [key, minutes]);
  const { left, reachedZero } = useModuleClock(deadline);

  async function submit() {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError(null);
    const r = await submitEinbTest(land, set, answers);
    setBusy(false);
    if ("error" in r) { setError(r.error); sent.current = false; return; }
    setResult(r);
    addWrong(land, r.review.filter((x) => !x.right).map((x) => x.title));
    clearAnswers(key);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  useEffect(() => { if (reachedZero && !result) void submit(); }); // time is up: score what is answered

  const pick = (title: string, id: string) => setAnswers((a) => { const n = { ...a, [title]: id }; saveAnswers(key, n); return n; });
  const answered = questions.filter((q) => answers[q.title]).length;

  if (result) {
    const wrong = result.review.filter((x) => !x.right);
    const shown = showAll ? result.review : wrong;
    return (
      <div className="space-y-5">
        <div className={`rounded-2xl border-2 p-5 ${result.passNaturalisation ? "border-emerald-600 bg-emerald-50" : "border-amber-500 bg-amber-50"}`}>
          <p className="text-2xl font-semibold text-almi-ink">{result.correct} von {result.total} richtig</p>
          <p className="mt-1 text-sm text-almi-text">
            {result.passNaturalisation
              ? `Bestanden: ${passMark} richtige Antworten reichen für den Einbürgerungstest.`
              : result.passCourse
                ? `Für den Einbürgerungstest fehlen ${passMark - result.correct}: Sie brauchen ${passMark} von 33. Mit ${courseMark} oder mehr hätten Sie den Test „Leben in Deutschland“ am Ende des Orientierungskurses bestanden.`
                : `Nicht bestanden: Sie brauchen ${passMark} von 33 für den Einbürgerungstest (${courseMark} für den Test „Leben in Deutschland“ im Orientierungskurs).`}
          </p>
          <p className="mt-2 text-xs text-almi-text-muted">AlmiGoethe practice result with the official BAMF questions; not an official result.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold text-almi-ink">{showAll ? "Alle Fragen" : `Ihre Fehler (${wrong.length})`}</h2>
          <button type="button" className="text-sm font-semibold text-almi-coral-text underline" onClick={() => setShowAll((v) => !v)}>{showAll ? "Nur Fehler zeigen" : "Alle 33 Fragen zeigen"}</button>
        </div>
        {shown.length === 0 && <p className="text-sm text-almi-text">Keine Fehler. Sehr gut!</p>}
        {shown.map((x) => <KatalogQuestion key={x.title} q={x} value={x.given} mark={{ given: x.given, answer: x.answer }} disabled />)}
        <div className="flex flex-wrap gap-3">
          <Link href={`/einbuergerungstest/test?land=${land}`} className="rounded-xl bg-almi-accent px-4 py-2 text-sm font-semibold text-white">Neuer Test</Link>
          <Link href={`/einbuergerungstest/katalog?land=${land}&fehler=1`} className="rounded-xl border border-almi-accent px-4 py-2 text-sm font-semibold text-almi-coral-text">Fehler üben</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-almi-bg-peach bg-white/95 px-4 py-2 text-sm shadow-sm backdrop-blur">
        <span className="font-semibold text-almi-ink" aria-live="polite">{left === null ? "…" : fmtClock(left)} <span className="font-normal text-almi-text-muted">von {minutes}:00</span></span>
        <span className="text-almi-text">{answered} / {questions.length} beantwortet · {landName}</span>
      </div>
      {questions.map((q, i) => <KatalogQuestion key={q.title} q={q} n={i + 1} value={answers[q.title] ?? null} onPick={(id) => pick(q.title, id)} />)}
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button type="button" disabled={busy} onClick={() => void submit()} className="w-full rounded-xl bg-almi-accent px-4 py-3 text-base font-semibold text-white disabled:opacity-60 sm:w-auto">
        {busy ? "Wird ausgewertet…" : `Test abgeben (${answered} von ${questions.length} beantwortet)`}
      </button>
    </div>
  );
}
