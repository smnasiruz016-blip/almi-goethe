// RR-482 round 2 · practise the official BAMF catalogue: the 300 general questions + the Land's ten, one by one, with the answer shown
// right after each try; or only the questions answered wrongly before (?fehler=1).
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { BUNDESLAENDER, isBundeslandCode } from "@/lib/exams/civic-factbase";
import { practiceQuestions } from "@/lib/rr482b/serve";
import { KatalogPractice } from "@/components/rr482b/KatalogPractice";

export const dynamic = "force-dynamic";

export default async function EinbKatalogPage({ searchParams }: { searchParams: Promise<{ land?: string; nr?: string; fehler?: string }> }) {
  await requireUser();
  const { land, nr, fehler } = await searchParams;
  if (!isBundeslandCode(land)) redirect("/einbuergerungstest");
  const qs = await practiceQuestions(land);
  if (qs.length === 0) redirect(`/einbuergerungstest?land=${land}`);
  const onlyWrong = fehler === "1";
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · Einbürgerungstest · {BUNDESLAENDER[land].name}</p>
      <h1 className="text-2xl font-semibold text-almi-ink">{onlyWrong ? "Practise my mistakes" : "Practise the catalogue"}</h1>
      <KatalogPractice land={land} questions={qs} startAt={Number(nr) || 1} onlyWrong={onlyWrong} />
      <Link href={`/einbuergerungstest?land=${land}`} className="inline-block text-sm text-almi-text-muted underline">← Einbürgerungstest</Link>
    </div>
  );
}
