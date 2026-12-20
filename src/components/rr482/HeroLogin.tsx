"use client";

// RR-482 · the home hero's second link. Signed out: "Log in"; signed in: "Go to your practice"; before /api/me answers: nothing,
// so a signed-in learner never sees "Log in".
import Link from "next/link";
import { useSignedIn } from "@/components/useSignedIn";

export function HeroLogin() {
  const signedIn = useSignedIn();
  if (signedIn === null) return null;
  return signedIn ? (
    <Link href="/practice" className="text-sm font-medium text-almi-coral-text hover:underline">
      Go to your practice →
    </Link>
  ) : (
    <Link href="/login" className="text-sm font-medium text-almi-coral-text hover:underline">
      Already have an account? Log in →
    </Link>
  );
}
