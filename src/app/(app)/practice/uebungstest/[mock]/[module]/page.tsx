// RR-482 · Schreiben or Sprechen of one pack mock (B1 / B2 Übungstest 1–3): the pack's own tasks, the official module time, and the
// pack's models after the learner has written or spoken. App content: nothing is stored.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { productiveBySlug } from "@/lib/rr482/pack-productive";
import { MockProductive } from "@/components/rr482/MockProductive";
import { RR420_TRADEMARK } from "@/lib/rr420/labels";

export default async function UebungstestModulePage({ params }: { params: Promise<{ mock: string; module: string }> }) {
  await requireUser();
  const { mock, module } = await params;
  const p = productiveBySlug(mock);
  if (!p || (module !== "schreiben" && module !== "sprechen")) notFound();
  const s = module === "schreiben";
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · {p.ref.level} · Übungstest {p.ref.n} · {s ? "Schreiben" : "Sprechen"}</p>
      <h1 className="text-2xl font-semibold text-almi-ink" lang="de">{p.title}</h1>
      <p className="text-sm text-almi-text">
        {s
          ? `${p.schreiben.tasks.length} tasks, ${p.schreiben.minutes} minutes in all, as in the exam. You can change your texts until you submit; they are kept on this device if you reload.`
          : `${p.sprechen.teile.length} Teile · ${p.sprechen.time}. First ${p.sprechen.prepMinutes} minutes of preparation, as in the exam; then speak each Teil aloud. In the exam you speak with a partner and two examiners; here you speak alone and compare with the pack's model conversations.`}
      </p>
      {(s ? p.schreiben.scoring : p.sprechen.scoring) && <p className="text-xs text-almi-text-muted" lang="de">{s ? p.schreiben.scoring : p.sprechen.scoring}</p>}
      <MockProductive slug={p.slug} module={module} minutes={p.schreiben.minutes} tasks={s ? p.schreiben.tasks : undefined} teile={s ? undefined : p.sprechen.teile} prepMinutes={p.sprechen.prepMinutes} />
      <Link href="/practice/modelltests#uebungstests" className="inline-block text-sm font-semibold text-almi-coral-text underline">← All tests</Link>
      <p className="text-xs text-almi-text-muted">Original AlmiGoethe practice material in the exam format; results and models are AlmiGoethe estimates, not an official result. {RR420_TRADEMARK}</p>
    </div>
  );
}
