"use client";

// Client runner for one exam practice item. Renders the task (objective MCQ /
// gap-fill, or a productive writing/speaking prompt), submits to /api/exams/submit,
// and renders the exam's OWN result honestly:
//   • TestDaF  → an independent per-section TDN. NO total. NO pass/fail. Ever.
//   • telc     → a percentage against the 60% mark, with a verdict.
//   • telc B2  → an amber banner: the official pass threshold is pending confirmation.

import { useMemo, useState } from "react";
import type { ClientItem } from "@/lib/exams/pick";
import { countWords } from "@/lib/rr452/words";

/** RR-452: the written summary of TestDaF "Fehler in der Zusammenfassung" follows the lecture in the script; it is the
 *  learner's sheet (shown), not audio (never spoken). The same split as src/lib/rr452/exam-audio.ts SUMMARY_SPLIT. */
const SUMMARY_SPLIT = /\n\s*ZUSAMMENFASSUNG:\s*/;

/** The listening transcript, offered only AFTER the answers are in: in the exam there is no text to read along. */
function Transcript({ obj }: { obj: { audioScript?: string; segments?: { id: string; label?: string; script: string }[] } | null }) {
  if (!obj?.audioScript && !obj?.segments?.length) return null;
  const script = obj.audioScript ? obj.audioScript.split(SUMMARY_SPLIT)[0] : null;
  return (
    <details className="mt-6 rounded-2xl border border-almi-bg-peach bg-almi-paper p-4">
      <summary className="cursor-pointer text-sm font-semibold text-almi-ink">Transcript of what you heard</summary>
      {script && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-almi-text">{script}</p>}
      {obj.segments?.map((s) => (
        <p key={s.id} className="mt-2 text-[15px] leading-relaxed text-almi-text">
          {s.label && <span className="font-semibold text-almi-ink">{s.label}: </span>}
          {s.script}
        </p>
      ))}
    </details>
  );
}

type Option = { id: string; text: string };
type Question = { id: string; stem: string; options?: Option[] };
type BankEntry = { id: string; text: string };
type Segment = { id: string; label?: string; script: string };
type NoteLine = { text: string; gap?: string };
type ObjectivePayload = {
  instructions?: string;
  passage?: string;
  audioScript?: string;
  // Several short spoken texts (telc HV Teil 1 speakers, B2 HV Teil 3 Ansagen).
  segments?: Segment[];
  // Shared option bank for a Zuordnung (LV Teil 1/2, HV Teil 1). Questions assign INTO it.
  bank?: BankEntry[];
  // Note-sheet skeleton for note-taking (C1H HV Teil 3). Gap lines carry the question id.
  notizen?: NoteLine[];
  questions: Question[];
};
type ProductivePayload = {
  situation: string;
  instruction: string;
  wordMin?: number;
  wordMax?: number;
  prepSeconds?: number;
  speakSeconds?: number;
};

type Trait = "strong" | "adequate" | "limited";
type Feedback = {
  communication: Trait;
  coherence: Trait;
  range: Trait;
  accuracy: Trait;
  strengths: string[];
  improvements: string[];
  overallComment: string;
};
type TestDafResult = {
  pointsEst: [number, number];
  maxPoints: number;
  tdnLabel: string;
  tdn: string;
  cefr: string;
};
type TelcResult = {
  label: string;
  part: "written" | "oral";
  percent: number;
  pointsEst: [number, number] | null;
  maxPoints: number | null;
  verdict: "passed" | "borderline" | "not-yet";
};
type DtzResult = {
  label: string; // section name (Hören / Lesen / Schreiben / Sprechen)
  pointsEst: [number, number];
  sectionMax: number; // this section's slice of the 100 total
  percentOfSection: number;
};
type EinbResult = {
  label: string; // civic domain
  correct: number;
  total: number;
  passMark: number; // 17
  questionCount: number; // 33
};
type DshResult = {
  label: string; // section
  percent: number;
  weight: number; // 2/2/1/2 for written; 0 for oral
  countsTowardGrade: boolean;
};
type OesdResult = {
  label: string; // section
  module: "written" | "oral";
  percent: number;
  passPercent: number; // 60
  verdict: "passed" | "borderline" | "not-yet";
};
type Outcome = {
  pointsEarned?: number;
  pointsMax?: number;
  testDaf?: TestDafResult;
  telc?: TelcResult;
  dtz?: DtzResult;
  einb?: EinbResult;
  dsh?: DshResult;
  oesd?: OesdResult;
  feedback?: Feedback;
};

const TRAIT_LABEL: Record<Trait, string> = {
  strong: "Strong",
  adequate: "Adequate",
  limited: "Room to grow",
};
const VERDICT_LABEL: Record<TelcResult["verdict"], string> = {
  passed: "On track to pass (≥60%)",
  borderline: "Borderline — close to the 60% mark",
  "not-yet": "Not yet at the 60% mark",
};

const wordCount = countWords; // RR-452: the one shared rule

export function ExamItemRunner({
  item,
  choices,
  isTestDaf,
  thresholdPending,
}: {
  item: ClientItem;
  /** For a 1-of-2 writing task: the two themes. The learner picks one before writing. */
  choices?: ClientItem[];
  isTestDaf: boolean;
  thresholdPending: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // 1-of-2 writing: which theme the learner chose (null = not chosen yet).
  const isChoice = !!(choices && choices.length === 2);
  const [chosen, setChosen] = useState<number | null>(null);

  // The item that will actually be submitted: the chosen theme, or the single item.
  const activeItem = isChoice && chosen != null ? choices![chosen] : item;
  const isObjective = activeItem.kind === "objective";
  const obj = isObjective ? (activeItem.payload as ObjectivePayload) : null;
  const prod = !isObjective ? (activeItem.payload as ProductivePayload) : null;
  const words = useMemo(() => wordCount(text), [text]);

  async function submit() {
    setBusy(true);
    setError(null);
    setUpgrade(null);
    const response = isObjective
      ? { answers }
      : activeItem.kind === "speaking"
        ? { transcript: text }
        : { text };
    try {
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // For a 1-of-2 writing task, submit the CHOSEN theme's id (activeItem).
        body: JSON.stringify({ itemId: activeItem.id, response }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (res.status === 402 && data.upgradeUrl) setUpgrade(data.upgradeUrl);
        setError(data.error ?? "Something went wrong.");
        return;
      }
      setOutcome(data.outcome as Outcome);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  const answeredAll = isObjective
    ? (obj?.questions ?? []).every((q) => answers[q.id])
    : isChoice
      ? chosen != null && text.trim().length > 0
      : text.trim().length > 0;

  if (outcome) {
    return (
      <>
        <ExamResult
          outcome={outcome}
          isTestDaf={isTestDaf}
          thresholdPending={thresholdPending}
          onAgain={() => window.location.reload()}
        />
        {activeItem.audio && <Transcript obj={obj} />}
      </>
    );
  }

  return (
    <div className="space-y-6">
      {obj?.instructions && <p className="text-sm text-almi-text-muted">{obj.instructions}</p>}

      {obj?.passage && (
        <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-[15px] leading-relaxed text-almi-ink">
          {obj.passage}
        </div>
      )}

      {/* RR-452: the pre-rendered audio (free Edge voices, rendered once, listen-checked), one player per part. The text is
          not shown before the answers: the transcript opens after submitting. */}
      {activeItem.audio && (
        <div className="space-y-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-4" data-testid="exam-audio">
          <p className="text-sm font-semibold text-almi-ink">🎧 Hören Sie {activeItem.audio.length > 1 ? "die Texte" : "den Text"}</p>
          {activeItem.audio.map((a, i) => (
            <div key={a.url}>
              {a.label && <p className="mb-1 text-sm font-semibold text-almi-ink">{a.label}</p>}
              <audio controls preload="none" src={a.url} className="w-full" aria-label={a.label ?? `Hörtext ${i + 1}`} />
            </div>
          ))}
          <p className="text-xs text-almi-text-muted">Computer-generated German voices, pre-recorded. The transcript opens after you submit.</p>
        </div>
      )}
      {activeItem.audio && obj?.audioScript && SUMMARY_SPLIT.test(obj.audioScript) && (
        <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-[15px] leading-relaxed text-almi-ink">
          <p className="mb-2 text-sm font-semibold">Zusammenfassung</p>
          {obj.audioScript.split(SUMMARY_SPLIT)[1]}
        </div>
      )}

      {!activeItem.audio && obj?.audioScript && (
        <details className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-4">
          <summary className="cursor-pointer text-sm font-semibold text-almi-ink">
            🎧 Audio transcript (no audio for this item: read to practise)
          </summary>
          <p className="mt-3 text-[15px] leading-relaxed text-almi-text">{obj.audioScript}</p>
        </details>
      )}

      {/* Several short spoken texts (HV Teil 1 speakers, B2 HV Teil 3 Ansagen). The
          client receives these in `segments`; without this branch a Zuordnung showed
          questions with nothing to read. RR-452: shown only when the item has no checked audio. */}
      {!activeItem.audio && obj?.segments && obj.segments.length > 0 && (
        <details open className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-4">
          <summary className="cursor-pointer text-sm font-semibold text-almi-ink">
            🎧 Aussagen (kein Audio für diese Aufgabe — zum Üben als Text)
          </summary>
          <div className="mt-3 space-y-2 text-[15px] leading-relaxed text-almi-text">
            {obj.segments.map((s) => (
              <p key={s.id}>
                {s.label && <span className="font-semibold text-almi-ink">{s.label}: </span>}
                {s.script}
              </p>
            ))}
          </div>
        </details>
      )}

      {/* Shared Zuordnung bank. Client-facing (the learner reads it to assign); the
          per-question answer is the bank id, chosen below. */}
      {isObjective && obj?.bank && obj.bank.length > 0 && (
        <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
          <p className="text-sm font-semibold text-almi-ink">Zur Auswahl</p>
          <ul className="mt-2 space-y-1 text-sm text-almi-text">
            {obj.bank.map((b) => (
              <li key={b.id}>
                <span className="font-semibold text-almi-ink">{b.id})</span> {b.text}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Note-taking: render the note-sheet skeleton (context lines + inline gap
          inputs) instead of a flat question list. Gap lines carry the question id. */}
      {isObjective && obj?.notizen && obj.notizen.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
          {obj.notizen.map((line, i) => {
            const q = line.gap ? obj.questions.find((qq) => qq.id === line.gap) : undefined;
            if (!q) return <p key={i} className="text-sm font-semibold text-almi-ink">{line.text}</p>;
            const n = obj.questions.indexOf(q) + 1;
            return (
              <label key={i} className="block text-sm text-almi-text">
                <span className="text-almi-ink">{n}. {line.text}</span>
                <input
                  type="text"
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-almi-bg-peach px-3 py-2 text-sm"
                  placeholder="Ihre Notiz"
                />
              </label>
            );
          })}
        </div>
      )}

      {isObjective && !(obj?.notizen && obj.notizen.length > 0) &&
        obj?.questions.map((q, i) => (
          <fieldset key={q.id} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
            <legend className="px-1 text-sm font-semibold text-almi-ink">
              {i + 1}. {q.stem}
            </legend>
            <div className="mt-3 space-y-2">
              {q.options ? (
                q.options.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-almi-bg-peach/40">
                    <input
                      type="radio"
                      name={q.id}
                      value={o.id}
                      checked={answers[q.id] === o.id}
                      onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))}
                      className="mt-1"
                    />
                    <span className="text-sm text-almi-text">{o.text}</span>
                  </label>
                ))
              ) : obj?.bank && obj.bank.length > 0 ? (
                <select
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  className="w-full rounded-lg border border-almi-bg-peach px-3 py-2 text-sm"
                >
                  <option value="">— Zuordnung wählen —</option>
                  {obj.bank.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id}) {b.text}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  className="w-full rounded-lg border border-almi-bg-peach px-3 py-2 text-sm"
                  placeholder="Ihre Antwort"
                />
              )}
            </div>
          </fieldset>
        ))}

      {prod && (
        <div className="space-y-4">
          {isChoice ? (
            // 1-of-2 writing: show BOTH themes and let the learner pick one. The choice
            // is part of the task — you decide which topic you can best argue.
            <div className="space-y-3">
              <p className="text-sm text-almi-text-muted">
                Wählen Sie <strong>eines der beiden Themen</strong> und schreiben Sie dazu.
              </p>
              {choices!.map((c, idx) => {
                const p = c.payload as ProductivePayload;
                return (
                  <label
                    key={c.id}
                    className={`block cursor-pointer rounded-2xl border p-5 text-sm text-almi-text ${
                      chosen === idx ? "border-almi-coral bg-almi-coral/5" : "border-almi-bg-peach bg-almi-paper"
                    }`}
                  >
                    <span className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="thema"
                        checked={chosen === idx}
                        onChange={() => setChosen(idx)}
                        className="mt-1"
                      />
                      <span>
                        <span className="font-semibold text-almi-ink">
                          Thema {idx + 1}: {c.title}
                        </span>
                        <span className="mt-1 block">{p.situation}</span>
                        <span className="mt-2 block font-semibold text-almi-ink">Aufgabe</span>
                        <span className="mt-1 block">{p.instruction}</span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-sm text-almi-text">
              <p className="font-semibold text-almi-ink">Situation</p>
              <p className="mt-1">{prod.situation}</p>
              <p className="mt-3 font-semibold text-almi-ink">Aufgabe</p>
              <p className="mt-1">{prod.instruction}</p>
              {activeItem.kind === "speaking" && (
                <p className="mt-3 text-xs text-almi-text-muted">
                  This section takes a typed answer: type (or paste) what you would say. It is graded as a
                  transcript, never on accent or pronunciation.
                </p>
              )}
            </div>
          )}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={activeItem.kind === "speaking" ? 6 : 10}
            disabled={isChoice && chosen == null}
            className="w-full rounded-2xl border border-almi-bg-peach bg-white p-4 text-[15px] leading-relaxed text-almi-ink disabled:cursor-not-allowed disabled:bg-almi-bg/50"
            placeholder={isChoice && chosen == null ? "Wählen Sie zuerst ein Thema …" : "Schreiben Sie hier auf Deutsch …"}
          />
          <p className="text-xs text-almi-text-muted">
            {words} Wörter
            {prod.wordMin != null && prod.wordMax != null ? ` (Ziel: ${prod.wordMin}–${prod.wordMax})` : ""}
          </p>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-almi-coral/40 bg-almi-coral/5 px-4 py-3 text-sm text-almi-coral-text">
          {error}{" "}
          {upgrade && (
            <a href={upgrade} className="font-semibold underline">
              See plans
            </a>
          )}
        </p>
      )}

      <button
        type="button"
        disabled={busy || !answeredAll}
        onClick={submit}
        className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Wird bewertet …" : "Antwort abgeben →"}
      </button>
    </div>
  );
}

function TraitChip({ label, trait }: { label: string; trait: Trait }) {
  const tone =
    trait === "strong"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : trait === "adequate"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-almi-bg-peach text-almi-text border-almi-bg-peach";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${tone}`}>
      {label}: {TRAIT_LABEL[trait]}
    </span>
  );
}

function ExamResult({
  outcome,
  isTestDaf,
  thresholdPending,
  onAgain,
}: {
  outcome: Outcome;
  isTestDaf: boolean;
  thresholdPending: boolean;
  onAgain: () => void;
}) {
  const t = outcome.testDaf;
  const c = outcome.telc;
  const d = outcome.dtz;
  const e = outcome.einb;
  const h = outcome.dsh;
  const oe = outcome.oesd;
  return (
    <div className="space-y-6">
      {isTestDaf && t && (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/5 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
            TestDaF · section result
          </p>
          <p className="mt-2 text-4xl font-semibold text-almi-ink">{t.tdnLabel}</p>
          <p className="mt-1 text-sm text-almi-text">
            Estimated {t.pointsEst[0]}–{t.pointsEst[1]} / {t.maxPoints} points · CEFR {t.cefr}
          </p>
          <p className="mt-4 rounded-xl bg-almi-paper px-4 py-3 text-sm text-almi-text">
            TestDaF reports an <span className="font-semibold text-almi-ink">independent level for each
            section</span>. There is <span className="font-semibold text-almi-ink">no overall score and no
            pass or fail</span> — this is a practice estimate for this one section only. Universities
            often ask for TDN 4 in all four sections, but that is an admissions rule, not a TestDaF pass
            mark.
          </p>
        </div>
      )}

      {!isTestDaf && c && (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/5 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
            {c.label} · {c.part === "written" ? "written part" : "oral part"}
          </p>
          <p className="mt-2 text-4xl font-semibold text-almi-ink">{c.percent}%</p>
          {c.pointsEst && c.maxPoints != null && (
            <p className="mt-1 text-sm text-almi-text">
              Estimated {c.pointsEst[0]}–{c.pointsEst[1]} / {c.maxPoints} points
            </p>
          )}
          <p className="mt-3 text-sm font-semibold text-almi-ink">{VERDICT_LABEL[c.verdict]}</p>
          {thresholdPending ? (
            <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              The official pass threshold for telc B2 is <span className="font-semibold">pending
              confirmation</span>. This estimate uses telc&apos;s usual 60% guidance, but AlmiGoethe does
              not present it as an official threshold until it is verified from the telc B2 Handbuch.
            </p>
          ) : (
            <p className="mt-4 rounded-xl bg-almi-paper px-4 py-3 text-sm text-almi-text">
              telc asks for <span className="font-semibold text-almi-ink">60% in the written and in the oral part</span>,
              and the whole exam is taken together the first time. This is a practice estimate for one part, not an official telc result.
            </p>
          )}
        </div>
      )}

      {d && (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/5 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
            DTZ · {d.label}
          </p>
          <p className="mt-2 text-4xl font-semibold text-almi-ink">
            {d.pointsEst[0]}–{d.pointsEst[1]} <span className="text-2xl text-almi-text">/ {d.sectionMax}</span>
          </p>
          <p className="mt-1 text-sm text-almi-text">Estimated points from this section toward the 100 total.</p>
          <p className="mt-4 rounded-xl bg-almi-paper px-4 py-3 text-sm text-almi-text">
            The DTZ result is a <span className="font-semibold text-almi-ink">level, A2 or B1</span>. From 1 Nov 2026,
            B1 needs <span className="font-semibold text-almi-ink">Sprechen at B1, one written part (Hören/Lesen or Schreiben) at B1
            and the other written part at least at A2</span>. Your level comes from the full exam, not this one section. This is a
            practice estimate.
          </p>
        </div>
      )}

      {e && (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/5 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
            Einbürgerungstest · {e.label}
          </p>
          <p className="mt-2 text-4xl font-semibold text-almi-ink">
            {e.correct} <span className="text-2xl text-almi-text">/ {e.total} richtig</span>
          </p>
          <p className="mt-4 rounded-xl bg-almi-paper px-4 py-3 text-sm text-almi-text">
            The real Einbürgerungstest is <span className="font-semibold text-almi-ink">33 questions</span>,
            and you need <span className="font-semibold text-almi-ink">{e.passMark} correct</span> for naturalisation (15 of 33 gives the
            &apos;Leben in Deutschland&apos; course certificate). This
            is practice for one domain — it isn&apos;t a pass or fail on its own; the verdict comes from the
            full 33-question test.
          </p>
        </div>
      )}

      {h && (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/5 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
            DSH · {h.label}
          </p>
          <p className="mt-2 text-4xl font-semibold text-almi-ink">{h.percent}%</p>
          <p className="mt-4 rounded-xl bg-almi-paper px-4 py-3 text-sm text-almi-text">
            DSH gives one <span className="font-semibold text-almi-ink">weighted grade</span> from the four
            written sections (Hören and Lesen count double, Strukturen once, Textproduktion double):
            <span className="font-semibold text-almi-ink"> 57%+ is DSH-1 (≈B2), 67%+ DSH-2 (≈C1), 82%+ DSH-3 (≈C2)</span>.
            {h.countsTowardGrade ? " This section counts toward that grade." : " The oral part is assessed separately and is not in this weighted grade."} This is a practice estimate for one section.
          </p>
        </div>
      )}

      {oe && (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/5 p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
            ÖSD B1 · {oe.label} · {oe.module === "written" ? "schriftliches Modul" : "mündliches Modul"}
          </p>
          <p className="mt-2 text-4xl font-semibold text-almi-ink">{oe.percent}%</p>
          <p className="mt-1 text-sm font-semibold text-almi-ink">
            {oe.verdict === "passed" ? "On track (≈60% pass)" : oe.verdict === "borderline" ? "Borderline — near the ~60% mark" : "Not yet at the ~60% mark"}
          </p>
          <p className="mt-4 rounded-xl bg-almi-paper px-4 py-3 text-sm text-almi-text">
            ÖSD ZDÖ B1 has <span className="font-semibold text-almi-ink">two modules certified separately</span>:
            the written module (Lesen · Hören · Schreiben) and the oral module (Sprechen), each passed at 60 of
            100 points. This is a practice estimate for one section, not an ÖSD result.
          </p>
        </div>
      )}

      {outcome.feedback && (
        <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
          <p className="text-sm font-semibold text-almi-ink">Feedback</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <TraitChip label="Task" trait={outcome.feedback.communication} />
            <TraitChip label="Coherence" trait={outcome.feedback.coherence} />
            <TraitChip label="Range" trait={outcome.feedback.range} />
            <TraitChip label="Accuracy" trait={outcome.feedback.accuracy} />
          </div>
          {outcome.feedback.strengths.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-almi-text-muted">Strengths</p>
              <ul className="mt-1 list-inside list-disc text-sm text-almi-text">
                {outcome.feedback.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {outcome.feedback.improvements.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-almi-text-muted">
                Improvement opportunities
              </p>
              <ul className="mt-1 list-inside list-disc text-sm text-almi-text">
                {outcome.feedback.improvements.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {outcome.feedback.overallComment && (
            <p className="mt-3 text-sm text-almi-text">{outcome.feedback.overallComment}</p>
          )}
        </div>
      )}

      {outcome.pointsEarned != null && outcome.pointsMax != null && (
        <p className="text-xs text-almi-text-muted">
          Auto-marked: {outcome.pointsEarned} / {outcome.pointsMax} correct.
        </p>
      )}

      <button
        type="button"
        onClick={onAgain}
        className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-almi-coral px-7 py-3 text-base font-semibold text-almi-coral-text hover:bg-almi-coral/10"
      >
        Nächste Aufgabe →
      </button>
    </div>
  );
}
