"use client";

// RR-482 round 3 · a sign-up call to action ("Practise free") that a signed-in learner never sees, not even for a moment:
//   before /api/me answers → nothing;  signed out → the /signup link as written;  signed in → `signedIn` instead, or nothing.
import Link from "next/link";
import type { ReactNode } from "react";
import { useSignedIn } from "@/components/useSignedIn";

export function SignupCta({ className, children, signedIn }: { className: string; children: ReactNode; signedIn: { href: string; label: ReactNode } | null }) {
  const state = useSignedIn();
  if (state === null) return null;
  if (state) return signedIn ? <Link href={signedIn.href} className={className}>{signedIn.label}</Link> : null;
  return <Link href="/signup" className={className}>{children}</Link>;
}
