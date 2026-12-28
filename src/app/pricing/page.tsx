import Link from "next/link";
import { COURSE_IN, COURSE_LINE, ONLY_A1, TALK_LINE } from "@/lib/teach/inside";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { isBillingEnabled } from "@/lib/billing/plans";
import { practiceCounts } from "@/lib/rr482/counts";
// Family GlobalHeader + GlobalFooter come from the root layout.
import { PricingCheckoutButton } from "./PricingCheckoutButton";

// RR-495: the metadata is the same for every visitor (static), so it names neither the free 48 hours nor a count that could go stale
export const metadata: Metadata = {
  title: "Pricing — AlmiGoethe Pro, $15/month, cancel anytime",
  description:
    "AlmiGoethe Pro — $15/month. Cancel anytime. Honest AI feedback on Schreiben and Sprechen, whole timed Lesen and Hören Modelltests at every level, and CEFR-level estimates across A1–C2.",
};

// RR-495: the number of whole tests is counted from the database (active rows), never typed in
const testsLine = (n: number | null) =>
  n ? `${n} whole Lesen and Hören practice tests (Modelltests) plus a 4-module mock` : "Whole Lesen and Hören practice tests (Modelltests) at every level plus a 4-module mock";

const FEATURES = (tests: number | null) => [
  "Honest AI feedback on Schreiben and Sprechen",
  testsLine(tests),
  "CEFR-level estimates (A1–C2), shown as bands (never a fabricated overall)",
  "Adaptive practice that adjusts to your level",
  "Original material — never copied from Goethe",
  ...(COURSE_IN ? [COURSE_LINE, TALK_LINE] : []),
  "Cancel anytime from your account",
];

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ cancelled?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const billingLive = isBillingEnabled();
  const counts = await practiceCounts();

  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <div className="text-center">
          {/* RR-482 round 3: a signed-in learner never sees the 48-hour offer */}
          <h1 className="text-4xl font-semibold text-almi-ink">{user ? "$15/month. Cancel anytime." : "Try free for 48 hours, no card. Then $15/month."}</h1>
          <p className="mt-3 text-base text-almi-text-muted">
            One subscription. Honest AI feedback and whole practice tests. Cancel anytime.
          </p>
        </div>

        {params.cancelled && (
          <p className="mx-auto mt-6 max-w-md rounded-xl border border-almi-bg-peach bg-almi-paper px-4 py-3 text-center text-sm text-almi-text">
            Checkout cancelled. You can try again whenever you&apos;re ready.
          </p>
        )}

        {!billingLive && (
          <p className="mx-auto mt-6 max-w-md rounded-xl border border-almi-bg-peach bg-almi-paper px-4 py-3 text-center text-sm text-almi-text-muted">
            Billing is in setup. Sign-ups open shortly — leave your email on the homepage to be notified.
          </p>
        )}

        <div className="mx-auto mt-10 grid max-w-md gap-6">
          <PlanCard
            name="Pro"
            price="$15"
            period="/month"
            blurb="One subscription. Cancel anytime."
            features={FEATURES(counts?.testsTotal ?? null)}
            plan="monthly"
            isLoggedIn={Boolean(user)}
            billingLive={billingLive}
            featured
          />
        </div>

        <p className="mt-10 text-center text-xs text-almi-text-muted">
          {/* RR-495: the free 48 hours are named only to a visitor who is not signed in */}
          {user
            ? "$15 is charged at checkout and then monthly; cancel anytime from your account."
            : "No card for the free 48 hours. When you unlock, $15 is charged at checkout and then monthly; cancel anytime from your account."}
          {COURSE_IN && ` ${ONLY_A1}`}
        </p>
      </main>
    </div>
  );
}

function PlanCard({
  name,
  price,
  period,
  blurb,
  features,
  plan,
  isLoggedIn,
  billingLive,
  featured,
}: {
  name: string;
  price: string;
  period: string;
  blurb: string;
  features: string[];
  plan: "monthly" | "yearly";
  isLoggedIn: boolean;
  billingLive: boolean;
  featured?: boolean;
}) {
  return (
    <div
      className={
        "rounded-2xl border bg-almi-paper p-8 shadow-sm " +
        (featured ? "border-almi-coral/40 ring-2 ring-almi-coral/20" : "border-almi-bg-peach")
      }
    >
      {featured && (
        <p className="mb-3 inline-block rounded-md bg-almi-coral px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-almi-ink">
          Best value
        </p>
      )}
      <h2 className="text-xl font-semibold text-almi-ink">{name}</h2>
      <p className="mt-2">
        <span className="text-4xl font-bold text-almi-ink">{price}</span>
        <span className="text-almi-text-muted">{period}</span>
      </p>
      <p className="mt-2 text-sm text-almi-text-muted">{blurb}</p>

      <ul className="mt-6 space-y-2 text-sm text-almi-text">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <span aria-hidden className="mt-1 inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full bg-almi-teal" />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8">
        {!isLoggedIn ? (
          <Link
            href="/signup"
            className="inline-flex w-full min-h-[44px] items-center justify-center bg-almi-coral px-6 py-3 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep"
            style={{ borderRadius: 9999 }}
          >
            Try free for 48 hours, no card
          </Link>
        ) : (
          <PricingCheckoutButton plan={plan} disabled={!billingLive} />
        )}
      </div>
    </div>
  );
}
