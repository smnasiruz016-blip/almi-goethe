// RR-420 GZ-02 · the 60 Modelltests (6 levels × 5 tests × Lesen + Hören) and the six Schreiben/Sprechen packs. A test appears here
// only when its row is in the database and active; its last result is the learner's own scored attempt (real data, nothing invented).
// RR-482: + the six pack Übungstests (B1/B2 1–3, all four modules); every Lesen/Hören test is timed (official module time) and an
// unfinished one can be resumed (its clock kept running) or started new; the level's pass rule; the online-exam checklist.
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { startModelltest } from "@/lib/goethe/session";
import { MT_TOPIC } from "@/lib/rr420/format";
import { RR420_LEVELS } from "@/lib/rr420/content";
import { packUnits } from "@/lib/rr420/packs";
import { RR420_ORIGINAL, RR420_TRADEMARK } from "@/lib/rr420/labels";
import { PACK_MOCKS, packMockId, packMockSlug } from "@/lib/rr482/pack-mocks";
import { goethePassRule } from "@/lib/rr482/pass-rules";
import { OFFICIAL } from "@/lib/rr482/official";
import { OnlineExamChecklist } from "@/components/rr482/OnlineExamChecklist";

async function openTest(formData: FormData) {
  "use server";
  const user = await requireUser();
  const id = await startModelltest({ userId: user.id, itemId: String(formData.get("itemId") ?? "") });
  if (!id) redirect("/practice/modelltests?missing=1");
  redirect(`/practice/session/${id}`);
}

type Row = { id: string; level: string; module: string; title: string; timeLimitSeconds: number };
type Open = { sessionId: string; left: number };

function TestButton({ id, label, row, last, open }: { id: string; label: string; row?: Row; last?: { pointsEarned: number; pointsMax: number }; open?: Open }) {
  if (!row) return <span className="inline-flex min-h-[44px] items-center rounded-full border border-almi-bg-peach px-4 text-sm text-almi-text-muted">{label} · soon</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {open && (
        <Link href={`/practice/session/${open.sessionId}`} data-testid={`resume-${id}`} className="inline-flex min-h-[44px] items-center rounded-full bg-almi-coral px-4 text-sm font-semibold text-almi-ink">
          Resume {label} · {open.left > 0 ? `${Math.ceil(open.left / 60)} min left` : "time ran out"}
        </Link>
      )}
      <form action={openTest}>
        <input type="hidden" name="itemId" value={id} />
        <button type="submit" data-testid={`open-${id}`} className="min-h-[44px] rounded-full border border-almi-coral/50 bg-almi-coral/10 px-4 text-sm font-semibold text-almi-ink hover:border-almi-coral">
          {open ? `Start ${label} new` : label}{last ? ` · ${last.pointsEarned}/${last.pointsMax}` : ""}
        </button>
      </form>
    </span>
  );
}

export default async function ModelltestsPage({ searchParams }: { searchParams: Promise<{ missing?: string }> }) {
  const user = await requireUser();
  const { missing } = await searchParams;
  const rows = await prisma.goetheItem.findMany({ where: { topicTag: MT_TOPIC, active: true }, select: { id: true, level: true, module: true, title: true, timeLimitSeconds: true } });
  const ids = rows.map((r) => r.id);
  const last = rows.length
    ? await prisma.goetheAttempt.findMany({ where: { userId: user.id, itemId: { in: ids }, status: "SCORED" }, orderBy: { submittedAt: "desc" }, select: { itemId: true, pointsEarned: true, pointsMax: true } })
    : [];
  const unfinished = rows.length
    ? await prisma.goetheAttempt.findMany({ where: { userId: user.id, itemId: { in: ids }, status: "IN_PROGRESS", sessionId: { not: null } }, orderBy: { startedAt: "desc" }, select: { itemId: true, sessionId: true, startedAt: true } })
    : [];
  const lastOf = new Map<string, { pointsEarned: number; pointsMax: number }>();
  for (const a of last) if (!lastOf.has(a.itemId)) lastOf.set(a.itemId, a);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const now = Date.now();
  const openOf = new Map<string, Open>();
  for (const a of unfinished) {
    const r = byId.get(a.itemId);
    if (!r || openOf.has(a.itemId) || !a.sessionId) continue;
    openOf.set(a.itemId, { sessionId: a.sessionId, left: Math.max(0, Math.round((a.startedAt.getTime() + r.timeLimitSeconds * 1000 - now) / 1000)) });
  }
  const btn = (id: string, label: string) => <TestButton id={id} label={label} row={byId.get(id)} last={lastOf.get(id)} open={openOf.get(id)} />;
  const packLevels = [...new Set(PACK_MOCKS.map((p) => p.level))];
  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · Modelltests</p>
        <h1 className="mt-1 text-3xl font-semibold text-almi-ink">Timed practice tests, A1 to C2</h1>
        <p className="mt-2 max-w-2xl text-sm text-almi-text">
          Five Lesen and five Hören Modelltests per level, and for B1 and B2 three Übungstests with all four modules. Each Lesen and Hören
          test has every Teil, in order, with the item count of the exam format, and runs on the official module time: the clock keeps
          running if you reload or leave, and the module ends at zero. One point per item; then you see the points, the pass rule of your
          level, and every right answer and why. Hören audio uses computer-generated German voices, pre-rendered.
        </p>
      </header>
      {missing && <p className="rounded-xl border border-almi-coral/40 bg-almi-coral/5 px-4 py-3 text-sm text-almi-coral-text">That test is not available yet.</p>}

      <section id="uebungstests" className="rounded-2xl border border-almi-teal/40 bg-almi-paper p-5" data-testid="uebungstests">
        <h2 className="text-lg font-semibold text-almi-ink">Übungstests with all four modules · {packLevels.join(" and ")}</h2>
        <p className="mt-1 text-sm text-almi-text">
          Lesen and Hören are scored here; Schreiben and Sprechen show the official time, the task, and the models after you write or speak.
          Hören plays each recording as often as the exam does, with the spoken instructions.
        </p>
        <div className="mt-4 space-y-4">
          {packLevels.map((level) => (
            <div key={level} data-level={level}>
              <h3 className="text-sm font-semibold text-almi-ink">{level} · {goethePassRule(level).rule}</h3>
              <ul className="mt-2 space-y-2">
                {PACK_MOCKS.filter((p) => p.level === level).map((p) => (
                  <li key={p.mock} className="flex flex-wrap items-center gap-2" data-testid={`uebungstest-${packMockSlug(p)}`}>
                    <span className="w-28 text-sm font-semibold text-almi-ink">Übungstest {p.n}</span>
                    {btn(packMockId(p, "lesen"), `Lesen · ${OFFICIAL[level].lesen.minutes} min`)}
                    {btn(packMockId(p, "hoeren"), `Hören · ${OFFICIAL[level].hoeren.minutes} min`)}
                    <Link href={`/practice/uebungstest/${packMockSlug(p)}/schreiben`} className="inline-flex min-h-[44px] items-center rounded-full border border-almi-teal/50 px-4 text-sm font-semibold text-almi-ink">Schreiben</Link>
                    <Link href={`/practice/uebungstest/${packMockSlug(p)}/sprechen`} className="inline-flex min-h-[44px] items-center rounded-full border border-almi-teal/50 px-4 text-sm font-semibold text-almi-ink">Sprechen</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-almi-text-muted">
          A1, A2, C1 and C2 have no Übungstest with all four modules yet: their Lesen and Hören Modelltests are below, with Schreiben and Sprechen as separate tasks.
        </p>
      </section>

      {RR420_LEVELS.map((level) => {
        const units = packUnits(level);
        const n = (m: string) => units.filter((u) => u.module === m).length;
        return (
          <section key={level} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-level={level}>
            <h2 className="text-lg font-semibold text-almi-ink">{level}</h2>
            <p className="mt-1 text-xs text-almi-text-muted" data-testid={`rule-${level}`}>{goethePassRule(level).rule}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(["lesen", "hoeren"] as const).map((m) => (
                <div key={m}>
                  <h3 className="text-sm font-semibold text-almi-ink">{m === "lesen" ? "Lesen" : "Hören"} · {OFFICIAL[level][m].minutes} min</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5].map((t) => <li key={t}>{btn(`rr420-${level.toLowerCase()}-t${t}-${m}`, `Test ${t}`)}</li>)}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <Link href={`/practice/pack/${level.toLowerCase()}/schreiben`} className="font-semibold text-almi-coral-text underline">Schreiben · {n("schreiben")} tasks with model answers →</Link>
              <Link href={`/practice/pack/${level.toLowerCase()}/sprechen`} className="font-semibold text-almi-coral-text underline">Sprechen · {n("sprechen")} tasks with model answers →</Link>
            </div>
          </section>
        );
      })}
      <OnlineExamChecklist />
      <p className="text-xs text-almi-text-muted">{RR420_ORIGINAL} Results are a practice estimate, not an official Goethe-Zertifikat result. {RR420_TRADEMARK}</p>
    </div>
  );
}
