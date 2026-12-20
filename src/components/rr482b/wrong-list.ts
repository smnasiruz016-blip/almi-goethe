"use client";

// RR-482 round 2 · the learner's wrong answers (catalogue titles), kept on this device per Land, for "Fehler üben".
const KEY = (land: string) => `einb:wrong:${land}`;
export function wrongList(land: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY(land)) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}
export function addWrong(land: string, titles: string[]): void {
  try { localStorage.setItem(KEY(land), JSON.stringify([...new Set([...wrongList(land), ...titles])])); } catch { /* private mode */ }
}
export function removeWrong(land: string, title: string): void {
  try { localStorage.setItem(KEY(land), JSON.stringify(wrongList(land).filter((t) => t !== title))); } catch { /* private mode */ }
}
