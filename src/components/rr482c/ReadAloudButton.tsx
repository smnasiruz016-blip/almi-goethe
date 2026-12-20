"use client";

// RR-482 round 3 · "Vorlesen": plays the question's pre-rendered clip (free Edge voice, a static file). The page passes a URL only
// when the manifest holds a clip for exactly this text; if the file still fails to load, the button quietly disappears (nothing else
// changes on the page). Nothing is loaded until the learner presses it.
import { useEffect, useRef, useState } from "react";

export function ReadAloudButton({ src }: { src: string | null }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"idle" | "playing" | "gone">("idle");
  useEffect(() => () => ref.current?.pause(), []);
  useEffect(() => { ref.current?.pause(); setState("idle"); }, [src]);
  if (!src || state === "gone") return null;
  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (state === "playing") { a.pause(); a.currentTime = 0; setState("idle"); return; }
    a.play().then(() => setState("playing")).catch(() => setState("gone"));
  };
  return (
    <span className="inline-flex">
      <audio ref={ref} src={src} preload="none" onEnded={() => setState("idle")} onError={() => setState("gone")} />
      <button type="button" onClick={toggle} aria-pressed={state === "playing"}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-almi-bg-peach bg-white px-3 py-1 text-xs font-semibold text-almi-ink hover:border-almi-accent">
        <span aria-hidden>{state === "playing" ? "■" : "▶"}</span>
        {state === "playing" ? "Stopp" : "Vorlesen"}
      </button>
    </span>
  );
}
