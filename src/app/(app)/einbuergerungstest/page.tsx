// RR-482 round 2 · the Einbürgerungstest / "Leben in Deutschland" with the OFFICIAL BAMF catalogue: choose your Land, then take the
// 33-question test (60 minutes) or practise the catalogue (300 general questions + your Land's ten).
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { BUNDESLAENDER, BUNDESLAND_CODES, isBundeslandCode } from "@/lib/exams/civic-factbase";
import { KATALOG, PASS_COURSE, PASS_NATURALISATION, TEST_GENERAL, TEST_LAND, TEST_MINUTES, TEST_QUESTIONS } from "@/lib/rr482b/katalog";
import { katalogCounts } from "@/lib/rr482b/serve";

export const dynamic = "force-dynamic";

export default async function EinbuergerungstestPage({ searchParams }: { searchParams: Promise<{ land?: string }> }) {
  await requireUser();
  const { land: raw } = await searchParams;
  const land = isBundeslandCode(raw) ? raw : null;
  const counts = await katalogCounts(land);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">AlmiGoethe · Einbürgerungstest · Leben in Deutschland</p>
      <h1 className="text-2xl font-semibold text-almi-ink">Einbürgerungstest with the official BAMF questions</h1>
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-sm text-almi-text">
        <p>
          The test has <span className="font-semibold text-almi-ink">{TEST_QUESTIONS} questions ({TEST_GENERAL} general + {TEST_LAND} about your Land)</span> and lasts{" "}
          <span className="font-semibold text-almi-ink">{TEST_MINUTES} minutes</span>. Each question has four answers; one is right. You need{" "}
          <span className="font-semibold text-almi-ink">{`${PASS_NATURALISATION} of ${TEST_QUESTIONS}`}</span>{` for naturalisation; ${PASS_COURSE} of ${TEST_QUESTIONS} pass the `}
          &ldquo;Leben in Deutschland&rdquo; test at the end of the Orientierungskurs.
        </p>
        <p className="mt-2">
          The questions come from the official catalogue: 300 general questions and 10 for each Land. Practise all 310 that are yours.
        </p>
        <p className="mt-2 text-xs text-almi-text-muted">
          Source: BAMF, {KATALOG.title}, Stand {KATALOG.stand} (<a className="underline" href={KATALOG.url} rel="noopener noreferrer" target="_blank">bamf.de</a>). The right answers
          were checked against BAMF&rsquo;s own Online-Testcenter. The pictures are AlmiGoethe&rsquo;s own simplified drawings; the maps are made with Natural Earth, public domain.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-almi-ink">1 · Your Bundesland</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BUNDESLAND_CODES.map((c) => (
            <Link key={c} href={`/einbuergerungstest?land=${c}`} aria-current={land === c ? "true" : undefined}
              className={`rounded-xl border-2 px-3 py-2 text-sm ${land === c ? "border-almi-accent bg-almi-accent/10 font-semibold text-almi-ink" : "border-almi-bg-peach bg-white text-almi-text"}`}>
              {BUNDESLAENDER[c].name}
            </Link>
          ))}
        </div>
      </section>

      {land && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-almi-ink">2 · Practise · {BUNDESLAENDER[land].name}</h2>
          {counts.general === 0 ? (
            <p className="text-sm text-almi-text">The official catalogue is being loaded. Please come back soon.</p>
          ) : (
            <>
              {/* RR-495: one string per sentence, so no space between a number and the next word can be lost */}
              <p className="text-sm text-almi-text">{`${counts.general} general questions + ${counts.land} questions for ${BUNDESLAENDER[land].name}.`}</p>
              {counts.land < 10 && (
                <p className="text-xs text-almi-text-muted">
                  {`${10 - counts.land} of the 10 questions for ${BUNDESLAENDER[land].name} ${10 - counts.land === 1 ? "is" : "are"} not shown yet.`}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <Link href={`/einbuergerungstest/test?land=${land}`} className="rounded-xl bg-almi-accent px-4 py-2 text-sm font-semibold text-white">Start the test ({TEST_QUESTIONS} questions, {TEST_MINUTES} min)</Link>
                <Link href={`/einbuergerungstest/katalog?land=${land}`} className="rounded-xl border border-almi-accent px-4 py-2 text-sm font-semibold text-almi-coral-text">Practise the catalogue</Link>
                <Link href={`/einbuergerungstest/katalog?land=${land}&fehler=1`} className="rounded-xl border border-almi-bg-peach px-4 py-2 text-sm font-semibold text-almi-ink">Practise my mistakes</Link>
              </div>
            </>
          )}
        </section>
      )}
      <Link href="/exams/einbuergerungstest" className="inline-block text-sm text-almi-text-muted underline">← Einbürgerungstest sections</Link>
    </div>
  );
}
