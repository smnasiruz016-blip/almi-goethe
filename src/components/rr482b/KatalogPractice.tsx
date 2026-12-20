"use client";

// RR-482 round 2 · practise the catalogue question by question (the 300 general questions + the Land's ten), with the answer shown
// right after each try, or only the questions answered wrongly before ("Fehler üben").
import { useEffect, useMemo, useState } from "react";
import { checkEinbAnswer } from "@/app/(app)/einbuergerungstest/actions";
import type { ClientQ } from "@/lib/rr482b/serve";
import { KatalogQuestion } from "./KatalogQuestion";
import { addWrong, removeWrong, wrongList } from "./wrong-list";

export function KatalogPractice({ land, questions, startAt, onlyWrong }: { land: string; questions: ClientQ[]; startAt: number; onlyWrong: boolean }) {
  const [wrong, setWrong] = useState<string[] | null>(null);
  useEffect(() => setWrong(wrongList(land)), [land]);
  const list = useMemo(() => (onlyWrong ? questions.filter((q) => (wrong ?? []).includes(q.title)) : questions), [onlyWrong, questions, wrong]);
  const [i, setI] = useState(() => Math.max(0, questions.findIndex((q) => q.shown === startAt)));
  const [given, setGiven] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const q = list[Math.min(i, Math.max(0, list.length - 1))];

  if (onlyWrong && wrong === null) return <p className="text-sm text-almi-text">…</p>;
  if (!q) return <p className="text-sm text-almi-text" lang="de">Keine gespeicherten Fehler auf diesem Gerät. Machen Sie einen Test oder üben Sie den Katalog.</p>;

  async function check(id: string) {
    if (answer !== undefined) return;
    setGiven(id);
    const r = await checkEinbAnswer(q.title, id);
    if ("error" in r) { setError(r.error); return; }
    setAnswer(r.answer);
    if (r.right) { if (onlyWrong) removeWrong(land, q.title); } else addWrong(land, [q.title]);
  }
  const go = (d: number) => { setI((x) => Math.min(list.length - 1, Math.max(0, x + d))); setGiven(null); setAnswer(undefined); setError(null); if (onlyWrong) setWrong(wrongList(land)); };

  return (
    <div className="space-y-4">
      <p className="text-sm text-almi-text-muted">{onlyWrong ? `Fehler üben: ${Math.min(i, list.length - 1) + 1} von ${list.length}` : `Frage ${Math.min(i, list.length - 1) + 1} von ${list.length}`}</p>
      <KatalogQuestion q={q} value={given} onPick={(id) => void check(id)} mark={answer !== undefined ? { given, answer } : undefined} disabled={answer !== undefined} />
      {answer !== undefined && <p className={`text-sm font-semibold ${given === answer ? "text-emerald-700" : "text-red-700"}`} lang="de">{given === answer ? "Richtig." : "Leider falsch. Die richtige Antwort ist grün markiert."}</p>}
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} className="rounded-xl border border-almi-bg-peach px-4 py-2 text-sm font-semibold text-almi-ink disabled:opacity-40">← zurück</button>
        <button type="button" onClick={() => go(1)} disabled={i >= list.length - 1} className="rounded-xl bg-almi-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">nächste Frage →</button>
      </div>
    </div>
  );
}
