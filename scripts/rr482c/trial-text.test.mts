// RR-482 round 3 · offline proof: a signed-in learner never sees the 48-hour offer or a "Practise free" sign-up button on the home
// page or in the header (the AlmiCELPIP way, almi-celpip #32). No database, no network.
//   npx tsx scripts/rr482c/trial-text.test.mts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trialTextFor, withoutTrial } from "../../src/lib/billing/trial-text";
import { OFFER_LINE } from "../../src/lib/billing/offer";

const FILE = process.env.RR482C_HOME ?? "src/app/page.tsx"; // the RED proof points this at origin/main's home page
const OFFER = /Try free for 48 hours|try free for 48 hours|Free for 48 hours|free 48 hours/;
const CTA = /Practise free|Start practising free/;
let passed = 0, failed = 0;
const t = (name: string, fn: () => void) => {
  try { fn(); passed++; console.log(`  PASS  ${name}`); }
  catch (e) { failed++; process.exitCode = 1; console.log(`  FAIL  ${name}\n        ${String((e as Error).message).split("\n")[0].slice(0, 400)}`); }
};
const src = readFileSync(FILE, "utf8").replace(/\r\n/g, "\n");

t("signed in or not yet known: the offer line loses the trial clause and keeps the price", () => {
  assert.equal(trialTextFor(true, OFFER_LINE), "$15/month. Cancel anytime.");
  assert.equal(trialTextFor(null, OFFER_LINE), "$15/month. Cancel anytime.");
});
t("signed out: the owner's offer line is unchanged", () => assert.equal(trialTextFor(false, OFFER_LINE), OFFER_LINE));
t("every offer sentence of the home page reads cleanly without the trial clause", () => {
  assert.equal(withoutTrial("Try free for 48 hours, no card. Then $15/month, cancel anytime"), "$15/month, cancel anytime");
  assert.equal(withoutTrial("Free for 48 hours, no card. Then $15/month, cancel anytime · Lesen & Hören free · Original German material, never copied"), "$15/month, cancel anytime · Lesen & Hören free · Original German material, never copied");
  assert.equal(withoutTrial("Real Goethe modules at your level, honest per-module points estimates, original German material — try free for 48 hours, no card. Then $15/month."), "Real Goethe modules at your level, honest per-module points estimates, original German material. $15/month.");
  assert.equal(withoutTrial("Try free for 48 hours, no card. Then $15/month. Cancel anytime. Lesen and Hören practice is free; the free 48 hours also include one AI-scored Schreiben and one AI-scored Sprechen, and unlimited AI feedback is part of the subscription."), "$15/month. Cancel anytime. Lesen and Hören practice is free, and unlimited AI feedback is part of the subscription.");
});
// every offer string literal on the home page, whatever its wording: signed in, no trial words are left
t("no offer string on the home page keeps a trial word for a signed-in learner", () => {
  const lits = [...src.matchAll(/"([^"\n]*(?:48 hours)[^"\n]*)"|`([^`]*48 hours[^`]*)`/g)].map((m) => m[1] ?? m[2]);
  const left = lits.map((s) => withoutTrial(s.replace(/&amp;/g, "&"))).filter((s) => /48 hours|Try free|try free/.test(s));
  assert.deepEqual(left, []);
});

// ── the home page: every offer and every sign-up button is drawn only behind the /api/me answer ──
function bare(): string[] {
  const out: string[] = [];
  const re = new RegExp(`${OFFER.source}|${CTA.source}`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const i = m.index;
    const line = src.slice(src.lastIndexOf("\n", i) + 1, src.indexOf("\n", i));
    const before = src.slice(0, i);
    if (/^\s*(\/\/|\*|\{\/\*)/.test(line)) continue; // a comment
    const open = Math.max(before.lastIndexOf("<TrialText>"), before.lastIndexOf("<SignupCta"));
    const close = Math.max(before.lastIndexOf("</TrialText>"), before.lastIndexOf("</SignupCta>"));
    if (open > close) continue; // inside the probe-aware text or button
    if (/\{"[^"]*"\}<\/TrialText>/.test(line) && line.includes("<TrialText>")) continue;
    // a data string: allowed only when every place the page shows that data goes through <TrialText>
    if (/^\s*(a: )?"/.test(line)) {
      const arr = before.slice(before.lastIndexOf("const ")).match(/^const (\w+)/)?.[1];
      if (arr === "PRICING_LINES" && src.includes("<TrialText>{line}</TrialText>") && !/<span>\{line\}<\/span>/.test(src)) continue;
      if (arr === "FAQ" && src.includes("<TrialText>{f.a}</TrialText>") && !/<dd[^>]*>\{f\.a\}</.test(src)) continue;
    }
    out.push(`${FILE}: ${line.trim().slice(0, 100)}`);
  }
  return out;
}
t("the home page draws no 48-hour offer and no \"Practise free\" button before /api/me says signed out", () => {
  const b = bare();
  assert.deepEqual(b, [], `${b.length} bare: ${b.join(" | ")}`);
});
t("the sign-up button draws nothing until /api/me answers, and never the /signup link to a signed-in learner", () => {
  const s = readFileSync("src/components/rr482c/SignupCta.tsx", "utf8");
  assert.ok(/if \(state === null\) return null;/.test(s) && /if \(state\) return signedIn \?/.test(s));
});
t("the header (desktop and mobile menu) shows its \"Start practising free\" button only to a confirmed signed-out visitor", () => {
  for (const f of ["src/components/HeaderAuthNav.tsx", "src/components/HeaderMobileMenu.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.ok(/signedIn !== false \? null : \(\s*<Link\s+href=\{GET_STARTED_HREF\}/.test(s), `${f}: the sign-up button is not limited to signedIn === false`);
    assert.ok(!OFFER.test(s), `${f}: names the 48-hour offer`);
  }
  const nav = readFileSync("src/components/header-nav.ts", "utf8");
  const signedInNav = nav.slice(nav.indexOf("SIGNED_IN_NAV"), nav.indexOf("navFor"));
  assert.ok(!/free|48 hours/i.test(signedInNav), "the signed-in / unknown header links name a free offer");
});

console.log(`\nRR-482c trial text: ${passed} passed, ${failed} failed`);
