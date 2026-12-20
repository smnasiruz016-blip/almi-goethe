"use client";

// RR-482 gap 7 · the on-screen German keys of the digital exam (ä ö ü ß and capitals). A key inserts its letter at the cursor of the
// text field it belongs to; the field keeps its focus, so the learner can type on.
import type { RefObject } from "react";

const KEYS = ["ä", "ö", "ü", "ß", "Ä", "Ö", "Ü", "„", "“"];

export function UmlautKeys({ target, onChange }: { target: RefObject<HTMLTextAreaElement | HTMLInputElement | null>; onChange?: (v: string) => void }) {
  function put(k: string) {
    const el = target.current;
    if (!el) return;
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    const v = el.value.slice(0, s) + k + el.value.slice(e);
    // a React-controlled field needs the native setter, then an input event
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    onChange?.(v);
    el.focus();
    el.setSelectionRange(s + k.length, s + k.length);
  }
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="German letters" data-testid="umlaut-keys">
      {KEYS.map((k) => (
        <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => put(k)} className="min-h-[36px] min-w-[36px] rounded-md border border-almi-ink/15 bg-almi-paper px-2 text-sm font-semibold text-almi-ink hover:border-almi-coral">
          {k}
        </button>
      ))}
    </div>
  );
}
