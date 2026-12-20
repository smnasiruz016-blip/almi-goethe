// RR-482 gap 7 · what the digital and online (remote) Goethe exam asks of you, from the Durchführungsbestimmungen (Stand 1 Sep 2025)
// as summarised in the factory's official-specs file. Static text, no claims beyond it.
export const ONLINE_EXAM_CHECKLIST = [
  "Use Google Chrome on a computer.",
  "Internet of at least 5 Mbit/s (10 Mbit/s recommended).",
  "One monitor only.",
  "No headphones: in the online exam you hear Hören through the speakers.",
  "Be ready to show the whole room with your camera (a 360° room check).",
  "A toilet break does not stop the clock.",
] as const;

export const DIGITAL_CENTRE_NOTES = [
  "In a test centre, Lesen, Hören and Schreiben are on a computer with a German keyboard and headphones for Hören.",
  "You can change your answers until you submit the module (as in these practice tests).",
  "Sprechen stays on paper, face to face with the examiners.",
] as const;

export function OnlineExamChecklist() {
  return (
    <section className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-testid="online-exam-checklist">
      <h2 className="text-lg font-semibold text-almi-ink">Taking the digital or online exam?</h2>
      <h3 className="mt-3 text-sm font-semibold text-almi-ink">In a test centre</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-almi-text">{DIGITAL_CENTRE_NOTES.map((x) => <li key={x}>{x}</li>)}</ul>
      <h3 className="mt-3 text-sm font-semibold text-almi-ink">Online, from home: check before the day</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-almi-text">{ONLINE_EXAM_CHECKLIST.map((x) => <li key={x}>{x}</li>)}</ul>
      <p className="mt-2 text-xs text-almi-text-muted">From the Goethe-Institut exam regulations (Durchführungsbestimmungen, as of 1 Sep 2025). Your test centre&apos;s own instructions come first.</p>
    </section>
  );
}
