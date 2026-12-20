/**
 * RR-482 round 2 · serving the BAMF catalogue (server only): the live rows, the learner's copy without keys, the 33-question test draw,
 * and the scoring. Nothing is stored: the test and the practice keep their state on the learner's device.
 */
import { prisma } from "@/lib/prisma";
import { isBundeslandCode, type BundeslandCode } from "@/lib/exams/civic-factbase";
import { KATALOG_SECTION, KATALOG_LAND_SECTION, PASS_COURSE, PASS_NATURALISATION, TEST_GENERAL, TEST_LAND, TEST_QUESTIONS } from "./katalog";

import { toClient, type ClientQ, type Payload, type Row } from "./client-q";
import { pictureFor } from "./pictures";
export type { ClientQ } from "./client-q";

async function rows(land: BundeslandCode | null): Promise<Row[]> {
  const found = (await prisma.examItem.findMany({
    where: {
      exam: "EINBUERGERUNGSTEST",
      active: true,
      OR: [{ section: KATALOG_SECTION }, ...(land ? [{ section: KATALOG_LAND_SECTION, title: { startsWith: `Katalog ${land} ` } }] : [])],
    },
    select: { title: true, section: true, payload: true },
  })) as unknown as Row[];
  // a Land row must carry its own Land (never serve another Land's questions)
  // RR-482 round 3: a picture question is served only when its drawing exists in this deploy (an active row is never shown without its picture)
  return found.filter((r) => (r.section === KATALOG_SECTION || r.payload.bundesland === land) && (!r.payload.picture || pictureFor(r.payload.picture) !== null)).sort((a, b) => (a.section === b.section ? a.payload.nr - b.payload.nr : a.section === KATALOG_SECTION ? -1 : 1));
}

export async function katalogCounts(land: BundeslandCode | null) {
  const r = await rows(land);
  return { general: r.filter((x) => x.section === KATALOG_SECTION).length, land: r.filter((x) => x.section === KATALOG_LAND_SECTION).length };
}

/** every question a learner of this Land practises (300 + the Land's ten), without keys */
export async function practiceQuestions(land: BundeslandCode): Promise<ClientQ[]> {
  return (await rows(land)).map(toClient);
}

// ── the 33-question test ──
/** set = "<30 general numbers>_<3 Land numbers>", e.g. "4-17-…_2-5-9" (kept in the URL so a reload keeps the same test) */
export function parseSet(set: string | undefined): { general: number[]; land: number[] } | null {
  const m = String(set ?? "").match(/^([0-9-]+)_([0-9-]+)$/);
  if (!m) return null;
  const g = m[1].split("-").map(Number), l = m[2].split("-").map(Number);
  const ok = g.length === TEST_GENERAL && l.length === TEST_LAND && new Set(g).size === g.length && new Set(l).size === l.length && g.every((n) => Number.isInteger(n) && n >= 1 && n <= 300) && l.every((n) => Number.isInteger(n) && n >= 1 && n <= 10);
  return ok ? { general: g, land: l } : null;
}

function sample<T>(xs: T[], n: number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

/** a new random test: 30 of the live general questions + 3 of the Land's; null when the catalogue is not loaded */
export async function drawSet(land: BundeslandCode): Promise<string | null> {
  const r = await rows(land);
  const g = r.filter((x) => x.section === KATALOG_SECTION).map((x) => x.payload.nr);
  const l = r.filter((x) => x.section === KATALOG_LAND_SECTION).map((x) => x.payload.nr);
  if (g.length < TEST_GENERAL || l.length < TEST_LAND) return null;
  return `${sample(g, TEST_GENERAL).join("-")}_${sample(l, TEST_LAND).join("-")}`;
}

async function setRows(land: BundeslandCode, set: string): Promise<Row[] | null> {
  const s = parseSet(set);
  if (!s) return null;
  const r = await rows(land);
  const pick = [
    ...s.general.map((n) => r.find((x) => x.section === KATALOG_SECTION && x.payload.nr === n)),
    ...s.land.map((n) => r.find((x) => x.section === KATALOG_LAND_SECTION && x.payload.nr === n)),
  ];
  return pick.every(Boolean) ? (pick as Row[]) : null;
}

export async function testQuestions(land: BundeslandCode, set: string): Promise<ClientQ[] | null> {
  const r = await setRows(land, set);
  return r ? r.map(toClient) : null;
}

export type Review = ClientQ & { given: string | null; answer: string; right: boolean };
export type TestResult = { correct: number; total: number; passNaturalisation: boolean; passCourse: boolean; review: Review[] };

export async function scoreTest(landRaw: string, set: string, answers: Record<string, string>): Promise<TestResult | null> {
  if (!isBundeslandCode(landRaw)) return null;
  const r = await setRows(landRaw, set);
  if (!r || r.length !== TEST_QUESTIONS) return null;
  const review = r.map((x) => {
    const q = x.payload.questions[0];
    const given = typeof answers?.[x.title] === "string" && ["a", "b", "c", "d"].includes(answers[x.title]) ? answers[x.title] : null;
    return { ...toClient(x), given, answer: q.answer, right: given === q.answer };
  });
  const correct = review.filter((x) => x.right).length;
  return { correct, total: TEST_QUESTIONS, passNaturalisation: correct >= PASS_NATURALISATION, passCourse: correct >= PASS_COURSE, review };
}

/** one practice answer: right or not, and the key (only after the learner has answered) */
export async function checkOne(title: string, given: string): Promise<{ right: boolean; answer: string } | null> {
  if (!/^Katalog ((BW|BY|BE|BB|HB|HH|HE|MV|NI|NW|RP|SL|SN|ST|SH|TH) \d{2}|\d{3})$/.test(title) || !["a", "b", "c", "d"].includes(given)) return null;
  const r = (await prisma.examItem.findFirst({ where: { exam: "EINBUERGERUNGSTEST", active: true, section: { in: [KATALOG_SECTION, KATALOG_LAND_SECTION] }, title }, select: { payload: true } })) as unknown as { payload: Payload } | null;
  if (!r) return null;
  const answer = r.payload.questions[0].answer;
  return { right: given === answer, answer };
}
