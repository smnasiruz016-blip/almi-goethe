"use client";

// RR-482 round 2 · one catalogue question: the stem, its picture (an original drawing), and the four answers (text, or pictures 1–4).
import type { ClientQ } from "@/lib/rr482b/serve";
import { ReadAloudButton } from "@/components/rr482c/ReadAloudButton";

export function Svg({ markup, className }: { markup: string; className?: string }) {
  // the markup is one of our own constant drawings (src/lib/rr482b/pictures.ts), never user content
  return <span className={className} dangerouslySetInnerHTML={{ __html: markup }} />;
}

export type Mark = { given: string | null; answer?: string };

export function KatalogQuestion({ q, n, value, onPick, mark, disabled }: { q: ClientQ; n?: number; value: string | null; onPick?: (id: string) => void; mark?: Mark; disabled?: boolean }) {
  const pics = q.picture?.kind === "options" ? q.picture.options : null;
  return (
    <fieldset className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-4 shadow-sm sm:p-5" lang="de">
      <legend className="sr-only">Aufgabe {q.shown}</legend>
      <p className="text-xs font-semibold uppercase tracking-wider text-almi-text-muted">
        {n !== undefined ? `Frage ${n} · ` : ""}Aufgabe {q.shown}{q.land ? " · Bundesland" : ""}
      </p>
      <p className="mt-1 text-base font-semibold text-almi-ink">{q.stem}</p>
      {/* RR-482 round 3: read aloud (drawn only when this question has a clip) */}
      {q.audio && <div className="mt-2"><ReadAloudButton src={q.audio} /></div>}
      {q.picture?.kind === "stem" && <Svg markup={q.picture.svg} className="mt-3 block w-full max-w-md [&>svg]:h-auto [&>svg]:w-full" />}
      <div className={pics ? "mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" : "mt-3 space-y-2"}>
        {q.options.map((o, i) => {
          const chosen = value === o.id;
          const right = mark?.answer === o.id;
          const wrongPick = mark?.answer !== undefined && mark.given === o.id && !right;
          const tone = right ? "border-emerald-600 bg-emerald-50" : wrongPick ? "border-red-600 bg-red-50" : chosen ? "border-almi-accent bg-almi-accent/10" : "border-almi-bg-peach bg-white";
          return (
            <label key={o.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-sm text-almi-text ${tone} ${pics ? "flex-col items-center" : ""}`}>
              <input type="radio" name={q.title} value={o.id} checked={chosen} disabled={disabled} onChange={() => onPick?.(o.id)} className="mt-0.5 h-4 w-4 shrink-0" />
              {pics ? (
                <>
                  <Svg markup={pics[i]} className="block w-full max-w-[9rem] [&>svg]:h-auto [&>svg]:w-full" />
                  <span className="font-semibold">Bild {i + 1}</span>
                </>
              ) : (
                <span>{o.text}</span>
              )}
              {right && <span className="ml-auto text-xs font-bold text-emerald-700">richtig</span>}
              {wrongPick && <span className="ml-auto text-xs font-bold text-red-700">Ihre Antwort</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
