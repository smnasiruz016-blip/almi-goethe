// Practice one section item. Loads the learner's next active ExamItem (RR-452 sweep; answer key stripped),
// opens writing/speaking to paid users and the free 48 hours (RR-397), and hands off to the client runner, which
// submits to /api/exams/submit and renders the exam's own honest result.

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasPracticeAccess } from "@/lib/billing/free-access";
import { FreeTimeBanner } from "@/components/FreeTimeBanner";
import { examBySlug, sectionDefFor } from "@/lib/exams/registry";
import { getTelcConfig, isTelc, isTestDaf } from "@/lib/exams/scoring";
import { pickClientItem, isStateScoped, requestedCountFor } from "@/lib/exams/pick";
import { BUNDESLAENDER, BUNDESLAND_CODES, BUNDESLAND_ITEMS_PER_STATE } from "@/lib/exams/civic-factbase";
import { ExamItemRunner } from "@/components/exams/ExamItemRunner";

export default async function ExamSectionPracticePage({
  params,
  searchParams,
}: {
  params: Promise<{ exam: string; section: string }>;
  searchParams: Promise<{ land?: string; after?: string }>;
}) {
  const user = await requireUser();
  const { exam: examSlug, section: sectionSlug } = await params;
  const { land, after } = await searchParams;
  const examDef = examBySlug(examSlug);
  if (!examDef) notFound();
  const sectionDef = sectionDefFor(examDef.exam, sectionSlug);
  if (!sectionDef) notFound();

  const testDaf = isTestDaf(examDef.exam);
  const thresholdPending = isTelc(examDef.exam) && !getTelcConfig(examDef.exam).thresholdVerified;
  // RR-397: writing/speaking open for paid users and inside the free 48 hours (one AI-scored attempt of each, by aiGate()).
  const needsPaid = sectionDef.scoringMode === "AI" && !hasPracticeAccess(user);
  const stateScoped = isStateScoped(sectionDef.key);

  const result = needsPaid
    ? null
    : await pickClientItem(examDef.exam, sectionDef.key, { bundesland: land, userId: user.id, after: after ?? null });
  const item = result?.kind === "item" ? result.item : null;
  const choices = result?.kind === "choice" ? result.items : null;
  const needsLand = result?.kind === "needs-bundesland";

  // The sourced envelope vs what this Land can honestly supply. Shown, not hidden.
  const requested = stateScoped ? requestedCountFor(examDef.exam, sectionDef.key) : 0;
  const shortfall = stateScoped ? Math.max(0, requested - BUNDESLAND_ITEMS_PER_STATE) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
        {examDef.displayName} · {sectionDef.label}
      </p>
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold text-almi-ink">{item?.title ?? sectionDef.label}</h1>
        <Link href={`/exams/${examSlug}`} className="text-sm text-almi-text-muted underline">
          ← sections
        </Link>
      </div>
      {item?.prompt && <p className="text-base text-almi-text">{item.prompt}</p>}
      {item?.guidanceNote && (
        <p className="rounded-xl border border-almi-accent/30 bg-almi-accent/5 px-4 py-3 text-sm text-almi-text">
          💡 {item.guidanceNote}
        </p>
      )}

      {sectionDef.scoringMode === "AI" && (
        <FreeTimeBanner user={user} ai={sectionDef.kind === "speaking" ? "SPEAKING" : "WRITING"} />
      )}

      {needsPaid ? (
        <p className="text-sm text-almi-text-muted">Reading, listening and language-element practice stays free.</p>
      ) : needsLand ? (
        // No Land chosen — ASK. Never draw "any state": these answers are true of
        // exactly one Bundesland, and the wrong one is a wrong answer.
        <div className="space-y-4">
          <p className="rounded-xl border border-almi-accent/40 bg-almi-accent/10 px-4 py-3 text-sm text-almi-ink">
            The real Einbürgerungstest asks {requested} questions about <strong>your own Bundesland</strong>.
            Choose yours — we never mix Länder, because another state&apos;s answer is simply the wrong answer.
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {BUNDESLAND_CODES.map((c) => (
              <li key={c}>
                <Link
                  href={`/exams/${examSlug}/${sectionSlug}?land=${c}`}
                  className="flex min-h-[44px] items-center justify-center rounded-xl border border-almi-bg-peach bg-almi-paper px-3 py-2 text-center text-sm font-medium text-almi-ink hover:border-almi-coral"
                >
                  {BUNDESLAENDER[c].name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : choices ? (
        // 1-of-2 writing: two themes, the learner picks one. The choice is the task.
        <ExamItemRunner item={choices[0]} choices={choices} isTestDaf={testDaf} thresholdPending={thresholdPending} />
      ) : !item ? (
        <p className="rounded-xl border border-almi-coral/40 bg-almi-coral/5 px-4 py-3 text-sm text-almi-coral-text">
          No practice items are seeded for this section yet. Check back soon.
        </p>
      ) : (
        <>
          {stateScoped && land && (
            <p className="rounded-xl border border-almi-bg-peach bg-almi-bg px-4 py-3 text-sm text-almi-text">
              Practising <strong>{BUNDESLAENDER[land as keyof typeof BUNDESLAENDER]?.name}</strong>.{" "}
              <Link href={`/exams/${examSlug}/${sectionSlug}`} className="underline">
                Change Bundesland
              </Link>
              {shortfall > 0 && (
                <>
                  {" "}— we have {BUNDESLAND_ITEMS_PER_STATE} sourced questions per Land (Landeshauptstadt and
                  Landesparlament) against the {requested} the real test asks. We will not invent the{" "}
                  {shortfall === 1 ? "third" : "others"}; the official remaining one is picture-based
                  (Landeswappen), which a text engine cannot ask honestly.
                </>
              )}
            </p>
          )}
          <ExamItemRunner item={item} isTestDaf={testDaf} thresholdPending={thresholdPending} />
          {/* RR-452: the learner's sweep. Next item moves on from the item on screen to the next one of their own order that
              they have not had this round, so pressing it again and again reaches every item of the section. */}
          <Link
            href={`/exams/${examSlug}/${sectionSlug}?${land ? `land=${land}&` : ""}after=${item.id}`}
            data-testid="next-item"
            className="inline-flex min-h-[44px] items-center font-semibold text-almi-coral-text hover:underline"
          >
            Next item →
          </Link>
        </>
      )}

      <p className="text-xs text-almi-text-muted">
        Original to AlmiGoethe — never copied from official exam material. Practice estimate, not an
        official result.
      </p>
    </div>
  );
}
