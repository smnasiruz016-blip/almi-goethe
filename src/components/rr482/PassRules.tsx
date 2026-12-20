// RR-482 gap 2 · the pass rule of every exam, from the one source (src/lib/rr482/pass-rules.ts), plus the dated format changes.
import { FORMAT_NOTES, PASS_RULES, type PassRuleKey } from "@/lib/rr482/pass-rules";

export function PassRulesTable({ keys }: { keys?: PassRuleKey[] }) {
  const list = (keys ?? (Object.keys(PASS_RULES) as PassRuleKey[])).map((k) => [k, PASS_RULES[k]] as const);
  return (
    <div className="mt-6 rounded-2xl border border-almi-bg-peach bg-almi-paper p-4 text-left" data-testid="pass-rules">
      <p className="text-sm font-semibold text-almi-ink">How each exam is passed</p>
      <ul className="mt-2 space-y-2 text-sm text-almi-text">
        {list.map(([k, r]) => (
          <li key={k} data-rule={k}>
            <span className="font-semibold text-almi-ink">{r.exam}:</span> {r.rule}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FormatNotes() {
  return (
    <ul className="mt-4 space-y-1 text-xs text-almi-text-muted" data-testid="format-notes">
      {Object.entries(FORMAT_NOTES).map(([k, v]) => (
        <li key={k}>{v}</li>
      ))}
    </ul>
  );
}
