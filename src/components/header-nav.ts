// RR-452 · the header's own links, by sign-in state (shared by HeaderAuthNav and HeaderMobileMenu). The same fix as AlmiSpanish
// and AlmiFrench RR-450: before it the header was a static server component that always said "Log in" and "Start practising
// free", also to a signed-in learner.
export const SIGNED_OUT_NAV = [
  { label: "Practice", href: "/practice" },
  { label: "Log in", href: "/login" },
] as const;

export const SIGNED_IN_NAV = [
  { label: "Practice", href: "/practice" },
  { label: "Exams", href: "/exams" },
  { label: "Account", href: "/account" },
] as const;

// RR-482: null = /api/me has not answered yet → only the link both states share (never "Log in" to a signed-in learner)
export const UNKNOWN_NAV = [{ label: "Practice", href: "/practice" }] as const;
export const navFor = (signedIn: boolean | null) => (signedIn === null ? UNKNOWN_NAV : signedIn ? SIGNED_IN_NAV : SIGNED_OUT_NAV);

// Primary CTA (signed out only) → create an account and start practising.
export const GET_STARTED_HREF = "/signup";
export const GET_STARTED_LABEL = "Start practising free";
