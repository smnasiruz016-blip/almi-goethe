// RR-420 GZ-02 · the 60 Modelltests (6 levels × 5 tests × Lesen + Hören) and the six Schreiben/Sprechen packs. A test appears here
// only when its row is in the database and active; its last result is the learner's own scored attempt (real data, nothing invented).
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { startModelltest } from "@/lib/goethe/session";
import { MT_TOPIC } from "@/lib/rr420/format";
import { RR420_LEVELS } from "@/lib/rr420/content";
import { packUnits } from "@/lib/rr420/packs";
import { RR420_ORIGINAL, RR420_TRADEMARK } from "@/lib/rr420/labels";

async function openTest(formData: FormData) {
  "use server";
  const user = await requireUser();
  const id = await startModelltest({ userId: user.id, itemId: String(formData.get("itemId") ?? "") });
  if (!id) redirect("/practice/modelltests?missing=1");
  redirect(`/practice/session/${id}`);
}

export default async function ModelltestsPage({ searchParams }: { searchParams: Promise<{ missing?: string }> }) {
  const user = await requireUser();
  const { missing } = await searchParams;
  const rows = await prisma.goetheItem.findMany({ where: { topicTag: MT_TOPIC, active: true }, select: { id: true, level: true, module: true, title: true } });
  const last = rows.length
    ? await prisma.goetheAttempt.findMany({ where: { userId: user.id, itemId: { in: rows.map((r) => r.id) }, status: "SCORED" }, orderBy: { submittedAt: "desc" }, select: { itemId: true, pointsEarned: true, pointsMax: true } })
    : [];
  const lastOf = new Map<string, { pointsEarned: number; pointsMax: number }>();
  for (const a of last) if (!lastOf.has(a.itemId)) lastOf.set(a.itemId, a);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · Modelltests</p>
        <h1 className="mt-1 text-3xl font-semibold text-almi-ink">Full practice tests, A1 to C2</h1>
        <p className="mt-2 max-w-2xl text-sm text-almi-text">
          Five Modelltests per level. Each Lesen and Hören test has every Teil, in order, with the item count of the exam format. One
          point per item; you see the points and the 60% pass mark, then every right answer and why. Hören audio uses computer-generated German voices, pre-rendered.
        </p>
      </header>
      {missing && <p className="rounded-xl border border-almi-coral/40 bg-almi-coral/5 px-4 py-3 text-sm text-almi-coral-text">That test is not available yet.</p>}
      {RR420_LEVELS.map((level) => {
        const units = packUnits(level);
        const n = (m: string) => units.filter((u) => u.module === m).length;
        return (
          <section key={level} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-level={level}>
            <h2 className="text-lg font-semibold text-almi-ink">{level}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(["lesen", "hoeren"] as const).map((m) => (
                <div key={m}>
                  <h3 className="text-sm font-semibold text-almi-ink">{m === "lesen" ? "Lesen" : "Hören"}</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5].map((t) => {
                      const id = `rr420-${level.toLowerCase()}-t${t}-${m}`;
                      const row = byId.get(id);
                      const r = lastOf.get(id);
                      return (
                        <li key={t}>
                          {row ? (
                            <form action={openTest}>
                              <input type="hidden" name="itemId" value={id} />
                              <button type="submit" data-testid={`open-${id}`} className="min-h-[44px] rounded-full border border-almi-coral/50 bg-almi-coral/10 px-4 text-sm font-semibold text-almi-ink hover:border-almi-coral">
                                Test {t}{r ? ` · ${r.pointsEarned}/${r.pointsMax}` : ""}
                              </button>
                            </form>
                          ) : (
                            <span className="inline-flex min-h-[44px] items-center rounded-full border border-almi-bg-peach px-4 text-sm text-almi-text-muted">Test {t} · soon</span>
                          )}
                        </li>
                      );
                    })}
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
      <p className="text-xs text-almi-text-muted">{RR420_ORIGINAL} Results are a practice estimate, not an official Goethe-Zertifikat result. {RR420_TRADEMARK}</p>
    </div>
  );
}
