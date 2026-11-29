// RR-420 GZ-04 · one Schreiben or Sprechen task from the level's pack. Before submit: the task only. After submit (server action):
// the pack's model answers (sehr gut / gut / nicht bestanden, with notes), labelled as AlmiGoethe estimates.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { packUnits } from "@/lib/rr420/packs";
import { RR420_LEVELS, type Level } from "@/lib/rr420/content";
import { C2_LITERATURE_LINE, C2_REWRITE_LINE, FORM_CHECK_LINE, PACK_NOT_STORED, RR420_MODEL_LABEL, RR420_TRADEMARK } from "@/lib/rr420/labels";
import { PackMarkdown } from "@/components/goethe/PackMarkdown";
import { PackTaskForm } from "@/components/goethe/PackTaskForm";
import pack1 from "@/content/factory/goethe-b1-model-answers.json";

type P1 = { provenance: { number: string }; title: string; payload: { situation?: string; instruction?: string; taskPrompt?: string } };
const PACK1 = (pack1 as unknown as { items: P1[] }).items;

export default async function PackUnitPage({ params }: { params: Promise<{ level: string; module: string; unit: string }> }) {
  await requireUser();
  const { level: l, module, unit } = await params;
  const level = l.toUpperCase() as Level;
  if (!RR420_LEVELS.includes(level) || (module !== "schreiben" && module !== "sprechen")) notFound();
  const u = packUnits(level).find((x) => x.id === unit && x.module === module);
  if (!u) notFound();
  // B1 Pack 2 adds models to Pack 1 tasks: the task text is Pack 1's own (RR-401 data, already live)
  const p1 = u.pack1 === "sprechen" ? PACK1.filter((x) => /^T\d$/.test(x.provenance.number)) : u.pack1 ? PACK1.filter((x) => x.provenance.number === u.pack1) : [];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
        AlmiGoethe · {level} · {module === "schreiben" ? "Schreiben" : "Sprechen"}{u.test ? ` · Modelltest ${u.test}` : ""}
      </p>
      <h1 className="text-2xl font-semibold text-almi-ink" lang="de">{u.title}</h1>
      <p className="text-sm text-almi-text-muted" lang="de">{u.section}</p>
      {level === "C2" && module === "schreiben" && <p className="rounded-xl border border-almi-bg-peach bg-almi-bg px-4 py-3 text-sm text-almi-text" data-testid="c2-literature">{C2_LITERATURE_LINE}</p>}
      {u.kind === "rewrite" && <p className="rounded-xl border border-almi-accent/40 bg-almi-accent/10 px-4 py-3 text-sm text-almi-ink" data-testid="self-check">{C2_REWRITE_LINE}</p>}
      <section className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5" data-testid="pack-task">
        <h2 className="text-sm font-bold uppercase tracking-wider text-almi-text-muted">Task</h2>
        <div className="mt-3 space-y-3">
          {p1.map((x) => (
            <div key={x.provenance.number} className="space-y-1 text-sm text-almi-ink" lang="de">
              <p className="font-semibold">{x.title}</p>
              {[x.payload.situation, x.payload.instruction, x.payload.taskPrompt].filter(Boolean).map((t, i) => <p key={i} className="whitespace-pre-line">{t}</p>)}
            </div>
          ))}
          {p1.length > 0 && <p className="text-xs text-almi-text-muted">This task is from B1 Pack 1; Pack 2 adds the model answers shown after you submit.</p>}
          <PackMarkdown blocks={u.task} />
        </div>
      </section>
      <p className="text-xs text-almi-text-muted">{PACK_NOT_STORED}</p>
      <PackTaskForm
        unitId={u.id}
        kind={u.kind}
        formCount={u.solution?.length}
        rewrite={u.rewrite?.map((r) => ({ n: r.n, word: r.word }))}
        modelLabel={RR420_MODEL_LABEL}
        formLine={u.kind === "form" ? FORM_CHECK_LINE : undefined}
      />
      <Link href={`/practice/pack/${level.toLowerCase()}/${module}`} className="inline-block text-sm font-semibold text-almi-coral-text underline">← All {level} {module === "schreiben" ? "Schreiben" : "Sprechen"} tasks</Link>
      <p className="text-xs text-almi-text-muted">{RR420_TRADEMARK}</p>
    </div>
  );
}
