// Session driver: walks the user through a practice set or the full per-level
// mock. IN_PROGRESS step → composer; SCORED step → per-step result + advance; all
// steps done → the aggregate result. Advancing is an explicit server action.

import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSessionView, advanceSession, startSession, startModelltest } from "@/lib/goethe/session";
import { hasPracticeAccess } from "@/lib/billing/free-access";
import { MODULE_DEFS } from "@/lib/goethe/registry";
import { GoetheComposer } from "@/components/goethe/composer-map";
import { GoetheResult } from "@/components/goethe/GoetheResult";
import { GoetheSessionResult } from "@/components/goethe/GoetheSessionResult";
import { MockProgress } from "@/components/goethe/MockProgress";
import type { GoetheModule } from "@prisma/client";
import { isModelltest } from "@/lib/rr420/format";
import { sanitizeModelltest, type ClientModelltest } from "@/lib/rr420/modelltest";
import { ModelltestComposer } from "@/components/goethe/ModelltestComposer";
import { RR420_TRADEMARK } from "@/lib/rr420/labels";

// Strip any server-only answer key before sending the payload to the client.
// Objective items (Lesen, Hören) keep their questions but lose the `answer` field;
// the Hören audio script never goes to the client (audio is fetched server-side).
// Schreiben/Sprechen payloads carry no objective answer key.
function sanitizePayload(module: GoetheModule, payload: unknown): unknown {
  // RR-420: a whole Modelltest loses every key, every WARUM and every Hoeren script (the audio route serves the clip).
  if (isModelltest(payload)) return sanitizeModelltest(payload);
  const p = payload as Record<string, unknown>;
  if (module === "HOEREN") {
    const questions = (p.questions as { id: string; stem: string; options: unknown[] }[] | undefined) ?? [];
    // audioScript + answer stay server-side.
    return { questions: questions.map((q) => ({ id: q.id, stem: q.stem, options: q.options })) };
  }
  if (module === "LESEN") {
    const questions = (p.questions as { id: string; stem: string; options?: unknown[] }[] | undefined) ?? [];
    return {
      passages: p.passages,
      questions: questions.map((q) => ({ id: q.id, stem: q.stem, options: q.options })),
    };
  }
  // Schreiben and Sprechen carry no objective answer key.
  return payload;
}

export default async function SessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const user = await requireUser();
  const { sessionId } = await params;
  const session = await getSessionView(sessionId, user.id);
  if (!session) notFound();

  if (session.status === "COMPLETED") {
    // RR-452: a finished practice set leads straight to the next one at the same level and module: the learner's sweep serves
    // items not yet served this round, so pressing it again and again walks the whole bank. Not for the mock or a Modelltest.
    const practiceModule = session.mode === "PRACTICE_SET" && !session.attempts.some((a) => isModelltest(a.item.payload)) ? session.module : null;
    async function nextSet() {
      "use server";
      const u = await requireUser();
      const s = await getSessionView(sessionId, u.id);
      if (!s || s.mode !== "PRACTICE_SET" || !s.module) redirect("/practice");
      const def = MODULE_DEFS[s.module];
      if (def.scoringMode === "AI" && !hasPracticeAccess(u)) redirect("/pricing");
      const id = await startSession({ userId: u.id, mode: "PRACTICE_SET", level: s.level, module: s.module });
      redirect(id ? `/practice/session/${id}` : "/practice");
    }
    return (
      <>
        <GoetheSessionResult session={session} attempts={session.attempts} />
        {practiceModule && (
          <form action={nextSet} className="mx-auto mt-6 max-w-2xl">
            <button
              type="submit"
              data-testid="next-set"
              className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep"
            >
              Next set →
            </button>
            <p className="mt-2 text-xs text-almi-text-muted">
              More {MODULE_DEFS[practiceModule].label} at {session.level}, with items you have not had yet, until you have worked
              through every item at this level.
            </p>
          </form>
        )}
        {session.attempts.some((a) => isModelltest(a.item.payload)) && <p className="mx-auto mt-6 max-w-2xl text-xs text-almi-text-muted">{RR420_TRADEMARK}</p>}
      </>
    );
  }

  const current = session.attempts.find((a) => a.sessionStep === session.currentStep);
  if (!current) notFound();

  const def = MODULE_DEFS[current.module];
  const stepLabel = `Step ${session.currentStep + 1} of ${session.targetCount}`;
  const isLast = session.currentStep + 1 >= session.targetCount;
  const mockPlanSteps =
    session.mode === "MOCK" ? ((session.plan as GoetheModule[] | null) ?? []) : [];

  if (current.status === "SCORED") {
    async function advance() {
      "use server";
      const u = await requireUser();
      await advanceSession(sessionId, u.id);
      redirect(`/practice/session/${sessionId}`);
    }
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {mockPlanSteps.length > 0 && (
          <MockProgress plan={mockPlanSteps} currentStep={session.currentStep} />
        )}
        <p className="text-xs font-bold uppercase tracking-wider text-almi-text-muted">{stepLabel}</p>
        <GoetheResult def={def} item={current.item} attempt={current} variant="step" />
        <form action={advance}>
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep"
          >
            {isLast ? "See results →" : "Next step →"}
          </button>
        </form>
        {isModelltest(current.item.payload) && <p className="text-xs text-almi-text-muted">{RR420_TRADEMARK}</p>}
      </div>
    );
  }

  const itemId = current.item.id;
  async function restartModelltest() {
    "use server";
    const u = await requireUser();
    const id = await startModelltest({ userId: u.id, itemId });
    redirect(id ? `/practice/session/${id}` : "/practice/modelltests");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {mockPlanSteps.length > 0 && (
        <MockProgress plan={mockPlanSteps} currentStep={session.currentStep} />
      )}
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          {def.label} · {session.level} · {stepLabel}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-almi-ink">{current.item.title}</h1>
      </header>
      {isModelltest(current.item.payload) ? (
        <ModelltestComposer
          attemptId={current.id}
          payload={sanitizePayload(current.module, current.item.payload) as ClientModelltest}
          // RR-482: the module's official time runs from the attempt's start (server time), so it survives a reload
          deadline={current.item.timeLimitSeconds > 0 ? current.startedAt.getTime() + current.item.timeLimitSeconds * 1000 : null}
          serverNow={Date.now()}
          restartAction={restartModelltest}
        />
      ) : (
      <GoetheComposer
        attemptId={current.id}
        module={current.module}
        prompt={current.item.prompt}
        payload={sanitizePayload(current.module, current.item.payload)}
      />
      )}
      {isModelltest(current.item.payload) && <p className="text-xs text-almi-text-muted">{RR420_TRADEMARK}</p>}
    </div>
  );
}
