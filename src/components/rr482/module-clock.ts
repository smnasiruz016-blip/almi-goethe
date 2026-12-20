"use client";

// RR-482 · the module countdown (shared by the Modelltest runner and the Schreiben/Sprechen mock pages). The deadline comes from
// the server (attempt start + official module time) or, for app-content pages, from a start time stored on this device; the
// clock corrects for the device's own clock with the server's "now". Answers are kept in localStorage per attempt.
import { useEffect, useState } from "react";

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

/** seconds left (null = no timer), whether it reached zero, and whether it was ALREADY at zero when the page opened (= away) */
export function useModuleClock(deadline: number | null, serverNow?: number) {
  const [offset] = useState(() => (serverNow ? serverNow - Date.now() : 0));
  const [now, setNow] = useState<number | null>(null);
  const [expiredOnArrival, setExpiredOnArrival] = useState(false);
  useEffect(() => {
    const t0 = Date.now() + offset;
    setNow(t0);
    if (deadline !== null && t0 >= deadline) setExpiredOnArrival(true);
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [deadline, offset]);
  const left = deadline === null || now === null ? null : Math.max(0, Math.round((deadline - now) / 1000));
  return { left, reachedZero: left === 0, expiredOnArrival };
}

const KEY = (id: string) => `rr482:answers:${id}`;
export function savedAnswers(id: string): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(id)) ?? "{}");
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}
export function saveAnswers(id: string, a: Record<string, string>): void {
  try { localStorage.setItem(KEY(id), JSON.stringify(a)); } catch { /* private mode: the answers stay in memory only */ }
}
export function clearAnswers(id: string): void {
  try { localStorage.removeItem(KEY(id)); } catch { /* nothing to clear */ }
}

/** a device-side start time (app-content mock pages, which have no attempt row): set once, kept across reloads */
export function deviceStart(key: string, reset = false): number {
  const k = `rr482:start:${key}`;
  try {
    if (reset) localStorage.removeItem(k);
    const v = Number(localStorage.getItem(k));
    if (v > 0) return v;
    const t = Date.now();
    localStorage.setItem(k, String(t));
    return t;
  } catch {
    return Date.now();
  }
}
