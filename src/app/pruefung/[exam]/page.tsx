import { notFound } from "next/navigation";
import { buildExamMetadata } from "@/lib/exams/seo/meta";
import { ALL_EXAM_SEO, examSeoBySlug } from "@/lib/exams/seo/exams-data";
import { examHubUrl } from "@/lib/exams/seo/urls";
import { ExamHubPage } from "@/components/exams-seo/pages";

// RR-482: the page shows practice counts from the database, so it is rebuilt at most once an hour
export const revalidate = 3600;
export const dynamicParams = false;

// Prebuild the four exam hubs (the only prebuilt routes — the rest is on-demand ISR).
export function generateStaticParams() {
  return ALL_EXAM_SEO.map((e) => ({ exam: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ exam: string }> }) {
  const { exam } = await params;
  const e = examSeoBySlug(exam);
  if (!e) return {};
  return buildExamMetadata({
    title: `${e.name} — format, scoring and what it's for`,
    // RR-495: the Einbürgerungstest questions are the official BAMF catalogue, not original
    description:
      e.exam === "EINBUERGERUNGSTEST"
        ? `${e.tagline} Practise the official BAMF catalogue questions and a timed 33-question test.`
        : `${e.tagline} Free original ${e.name} practice with honest per-section feedback.`,
    path: examHubUrl(e.exam),
  });
}

export default async function Page({ params }: { params: Promise<{ exam: string }> }) {
  const { exam } = await params;
  const e = examSeoBySlug(exam);
  if (!e) notFound();
  return <ExamHubPage exam={e} />;
}
