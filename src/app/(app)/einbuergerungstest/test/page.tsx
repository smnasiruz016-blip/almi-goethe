// RR-482 round 2 · one 33-question Einbürgerungstest (30 general + 3 Land questions from the official BAMF catalogue, 60 minutes).
// The drawn questions are kept in the URL (?set=…), so a reload keeps the same test; the answers and the clock stay on this device.
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { BUNDESLAENDER, isBundeslandCode } from "@/lib/exams/civic-factbase";
import { PASS_COURSE, PASS_NATURALISATION, TEST_MINUTES } from "@/lib/rr482b/katalog";
import { drawSet, testQuestions } from "@/lib/rr482b/serve";
import { KatalogTest } from "@/components/rr482b/KatalogTest";

export const dynamic = "force-dynamic";

export default async function EinbTestPage({ searchParams }: { searchParams: Promise<{ land?: string; set?: string }> }) {
  await requireUser();
  const { land, set } = await searchParams;
  if (!isBundeslandCode(land)) redirect("/einbuergerungstest");
  const qs = set ? await testQuestions(land, set) : null;
  if (!qs) {
    const s = await drawSet(land);
    if (!s) redirect(`/einbuergerungstest?land=${land}`);
    redirect(`/einbuergerungstest/test?land=${land}&set=${s}`);
  }
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · Einbürgerungstest · {BUNDESLAENDER[land].name}</p>
      <h1 className="text-2xl font-semibold text-almi-ink">Test: 33 questions, {TEST_MINUTES} minutes</h1>
      <p className="text-sm text-almi-text">
        30 general questions and 3 about {BUNDESLAENDER[land].name}, drawn from the official BAMF catalogue. You can change your answers until you hand in the test; the
        clock keeps running if you leave the page. {PASS_NATURALISATION} correct answers pass the Einbürgerungstest ({PASS_COURSE} the &ldquo;Leben in Deutschland&rdquo; course test).
      </p>
      <KatalogTest land={land} landName={BUNDESLAENDER[land].name} set={set!} questions={qs} minutes={TEST_MINUTES} passMark={PASS_NATURALISATION} courseMark={PASS_COURSE} />
      <Link href={`/einbuergerungstest?land=${land}`} className="inline-block text-sm text-almi-text-muted underline">← Einbürgerungstest</Link>
    </div>
  );
}
