// RR-482 gap 4 · practice volume counted from the database (active rows). No number when the database cannot be read.
import { practiceCounts } from "@/lib/rr482/counts";

const EXAM_NAME: Record<string, string> = {
  TESTDAF: "TestDaF", TELC_B1: "telc B1", TELC_B2: "telc B2", TELC_C1_HOCHSCHULE: "telc C1 Hochschule", DTZ: "DTZ",
  EINBUERGERUNGSTEST: "Einbürgerungstest", DSH: "DSH", OESD_B1: "ÖSD B1",
};

export async function PracticeVolume({ level, exam }: { level?: string; exam?: string }) {
  const c = await practiceCounts();
  if (!c) return null;
  if (exam) {
    const n = c.exams[exam] ?? 0;
    return (
      <p className="mt-6 rounded-xl border border-almi-bg-peach bg-almi-paper px-4 py-3 text-sm text-almi-text" data-testid="practice-volume">
        Practice volume today: <strong className="text-almi-ink" data-count={n}>{n}</strong> {EXAM_NAME[exam] ?? exam} practice items (counted from our database).
      </p>
    );
  }
  const rows = level ? c.goethe.filter((l) => l.level === level) : c.goethe;
  return (
    <div className="mt-6 overflow-x-auto rounded-2xl border border-almi-bg-peach bg-almi-paper p-4" data-testid="practice-volume">
      <p className="text-sm font-semibold text-almi-ink">Practice volume today (counted from our database)</p>
      <table className="mt-2 w-full min-w-[420px] text-left text-sm">
        <thead className="text-xs text-almi-text-muted">
          <tr><th className="py-1 pr-3">Level</th><th className="pr-3">Lesen</th><th className="pr-3">Hören</th><th className="pr-3">Schreiben</th><th className="pr-3">Sprechen</th><th>Whole Modelltests</th></tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.level} data-level={l.level} className="border-t border-almi-bg-peach">
              <td className="py-1 pr-3 font-semibold text-almi-ink">{l.level}</td>
              <td className="pr-3">{l.items.LESEN}</td><td className="pr-3">{l.items.HOEREN}</td><td className="pr-3">{l.items.SCHREIBEN}</td><td className="pr-3">{l.items.SPRECHEN}</td><td>{l.tests}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!level && (
        <p className="mt-3 text-xs text-almi-text-muted">
          Goethe practice tasks: {c.goetheTotal} · whole Lesen/Hören Modelltests: {c.testsTotal} · other exams:{" "}
          {Object.entries(c.exams).map(([k, v]) => `${EXAM_NAME[k] ?? k} ${v}`).join(" · ")}
        </p>
      )}
    </div>
  );
}
