"use client";

// RR-452 · whether the visitor is signed in, for the header (AlmiSpanish / AlmiNorwegian pattern). One request to /api/me per
// page load, shared by the desktop nav and the mobile menu.
// RR-482: until it answers (and on the server) the answer is null = "not known yet": the header then shows neither "Log in" nor
// "Account", so a signed-in learner never sees "Log in", not even for the moment before /api/me answers.
import { useEffect, useState } from "react";

let probe: Promise<boolean> | null = null;

function ask(): Promise<boolean> {
  probe ??= fetch("/api/me", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { loggedIn: false }))
    .then((d: { loggedIn?: unknown }) => d.loggedIn === true)
    .catch(() => false);
  return probe;
}

export function useSignedIn(): boolean | null {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void ask().then((v) => {
      if (alive) setSignedIn(v);
    });
    return () => {
      alive = false;
    };
  }, []);
  return signedIn;
}
