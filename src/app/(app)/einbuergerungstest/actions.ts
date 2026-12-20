"use server";

// RR-482 round 2 · the Einbürgerungstest (official BAMF catalogue): score a 33-question test, or check one practice answer.
// Nothing is stored; the keys leave the server only after the learner has answered.
import { requireUser } from "@/lib/auth";
import { checkOne, scoreTest, type TestResult } from "@/lib/rr482b/serve";

export async function submitEinbTest(land: string, set: string, answers: Record<string, string>): Promise<TestResult | { error: string }> {
  await requireUser();
  const safe: Record<string, string> = {};
  for (const [k, v] of Object.entries(answers ?? {}).slice(0, 40)) if (typeof k === "string" && typeof v === "string") safe[k.slice(0, 40)] = v.slice(0, 1);
  const r = await scoreTest(String(land), String(set), safe);
  return r ?? { error: "This test could not be scored. Start a new test." };
}

export async function checkEinbAnswer(title: string, given: string): Promise<{ right: boolean; answer: string } | { error: string }> {
  await requireUser();
  const r = await checkOne(String(title).slice(0, 40), String(given).slice(0, 1));
  return r ?? { error: "This question could not be checked." };
}
