// RR-420 GZ-04 · every Schreiben or Sprechen task of one level's pack, grouped by the pack's own sections.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { packIntro, packUnits } from "@/lib/rr420/packs";
import { RR420_LEVELS, type Level } from "@/lib/rr420/content";
import { C2_LITERATURE_LINE, PACK_NOT_STORED, RR420_MODEL_LABEL, RR420_ORIGINAL } from "@/lib/rr420/labels";
import { PackMarkdown } from "@/components/goethe/PackMarkdown";

export default async function PackListPage({ params }: { params: Promise<{ level: string; module: string }> }) {
  await requireUser();
  const { level: l, module } = await params;
  const level = l.toUpperCase() as Level;
  if (!RR420_LEVELS.includes(level) || (module !== "schreiben" && module !== "sprechen")) notFound();
  const units = packUnits(level).filter((u) => u.module === module);
  const sections = [...new Set(units.map((u) => u.section))];
  const name = module === "schreiben" ? "Schreiben" : "Sprechen";
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · {level} · {name}</p>
      <h1 className="text-3xl font-semibold text-almi-ink">{level} {name}: {units.length} tasks with model answers</h1>
      <p className="text-sm text-almi-text">Choose a task, do it, submit, then compare with the model answers. {PACK_NOT_STORED}</p>
      <p className="text-xs text-almi-text-muted">Model answers: {RR420_MODEL_LABEL}.</p>
      {level === "C2" && module === "schreiben" && <p className="rounded-xl border border-almi-bg-peach bg-almi-bg px-4 py-3 text-sm text-almi-text" data-testid="c2-literature">{C2_LITERATURE_LINE}</p>}
      {sections.map((s) => (
        <section key={s} className="space-y-2">
          <h2 className="text-base font-semibold text-almi-ink" lang="de">{s}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {units.filter((u) => u.section === s).map((u) => (
              <li key={u.id}>
                <Link href={`/practice/pack/${level.toLowerCase()}/${module}/${u.id}`} className="block rounded-xl border border-almi-bg-peach bg-almi-paper px-4 py-3 text-sm text-almi-ink hover:border-almi-accent" lang="de">
                  {u.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <details className="rounded-xl border border-almi-bg-peach bg-almi-bg px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-almi-ink">About this pack (format and model-answer levels)</summary>
        <div className="mt-3"><PackMarkdown blocks={packIntro(level)} /></div>
      </details>
      <p className="text-xs text-almi-text-muted">{RR420_ORIGINAL}</p>
    </div>
  );
}
