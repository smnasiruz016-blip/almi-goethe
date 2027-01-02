/**
 * RR-482 · the ONE place a pass rule or a format date is written for the learner. Every page that states how an exam is passed
 * reads its sentence from here, and the RR-482 gate checks each number against GERMAN_official_specs_2026-12.md (the frozen source
 * of truth, compiled 18 Dec 2026). "60 % per module" is right ONLY for Goethe B1–C2; every other exam has its own rule.
 *
 * Pure (no database, no network).
 */

export type PassRuleKey =
  | "GOETHE_A1"
  | "GOETHE_A2"
  | "GOETHE_B1_C2"
  | "TELC"
  | "TELC_B1"
  | "DTZ"
  | "EINBUERGERUNGSTEST"
  | "OESD_B1"
  | "OESD_C2"
  | "DSH"
  | "TESTDAF";

export type PassRule = {
  exam: string;
  /** the rule, one sentence, as the learner reads it */
  rule: string;
  /** the date from which the rule applies, where the specs give one */
  since?: string;
  source: string;
};

export const PASS_RULES: Record<PassRuleKey, PassRule> = {
  GOETHE_A1: {
    exam: "Goethe-Zertifikat A1 (Start Deutsch 1)",
    rule: "Not modular: you pass with 60 of 100 points overall (75 written + 25 oral), and you must take all parts.",
    source: "Goethe DFB A1, Stand 1 Sep 2025",
  },
  GOETHE_A2: {
    exam: "Goethe-Zertifikat A2",
    rule: "You pass with at least 60 of 100 points overall AND at least 45 points in the written part AND at least 15 points in the oral part.",
    source: "Goethe DFB A2, Stand 1 Sep 2025",
  },
  GOETHE_B1_C2: {
    exam: "Goethe-Zertifikat B1, B2, C1 and C2",
    rule: "Modular: each module (Lesen, Hören, Schreiben, Sprechen) is passed on its own at 60 of 100 points (60 %).",
    source: "Goethe DFB B1/B2/C2 Stand 1 Sep 2025; C1 Stand 1 Sep 2023",
  },
  TELC: {
    exam: "telc Deutsch (B1, B2, C1 Hochschule)",
    rule: "You must reach 60 % in each part (the written part and the oral part).",
    source: "telc Übungstest / telc.net",
  },
  TELC_B1: {
    exam: "telc Deutsch B1",
    rule: "You pass with at least 180 of 300 points AND at least 135 of 225 in the written part AND at least 45 of 75 in the oral part (60 % in each part).",
    source: "telc Deutsch B1 Übungstest 1",
  },
  DTZ: {
    exam: "Deutsch-Test für Zuwanderer (DTZ)",
    rule: "From 1 Nov 2026, B1 needs Sprechen at B1, one written part (Hören/Lesen or Schreiben) at B1 AND the other written part at least at A2. Below A2 there is no certificate.",
    since: "1 Nov 2026",
    source: "IntTestV § 10 as changed by BGBl. I 2026 Nr. 306 (gesetze-im-internet.de, read on 2 January 2027)",
  },
  EINBUERGERUNGSTEST: {
    exam: "Einbürgerungstest / Leben in Deutschland",
    rule: "33 questions (30 general + 3 about your Land) in 60 minutes. You need 17 of 33 for naturalisation; 15 of 33 gives the 'Leben in Deutschland' course certificate after the Orientierungskurs.",
    source: "EinbTestV § 1; BAMF",
  },
  OESD_B1: {
    exam: "ÖSD Zertifikat Deutsch Österreich B1 (ZDÖ B1)",
    rule: "Two modules, each passed on its own: the written module with 135 of 225 points and the oral module with 45 of 75 (60% each).",
    source: "ÖSD ZDÖ B1 DFB 10/2023",
  },
  OESD_C2: {
    exam: "ÖSD Zertifikat C2 (ZC2)",
    rule: "From 1 Aug 2026: four modules of 40 points each; each module is passed at 24 of 40.",
    since: "1 Aug 2026",
    source: "ÖSD ZC2 DFB 08/2026",
  },
  DSH: {
    exam: "DSH",
    rule: "Written AND oral each at least 57 % gives DSH-1 (57 %), DSH-2 needs 67 % (full admission), DSH-3 needs 82 %. Each university sets its own exam within this framework.",
    source: "HRK/KMK Rahmenordnung (Nov 2015); Universität Potsdam DSH-Ordnung 2025",
  },
  TESTDAF: {
    exam: "TestDaF (digital)",
    rule: "No overall pass or fail: each of the four sections is reported as TDN 3, TDN 4 or TDN 5; universities set the level they need.",
    source: "g.a.s.t. TestDaF product sheet 03/2023",
  },
};

/** Format facts with a date: shown on the pages they concern. */
export const FORMAT_NOTES = {
  GOETHE_C1_2024:
    "Goethe-Zertifikat C1 has been modular since 1 Jan 2024: Lesen 4 Teile (65 min), Hören 4 Teile (about 40 min), Schreiben 2 tasks (about 230 and 120 words, 75 min), Sprechen about 20 min with 20 min preparation. The 2014 C1 format is no longer used.",
  GOETHE_A1_SPRECHEN_2027:
    "Start Deutsch 1 (A1) Sprechen Teil 2 and Teil 3 get a new card design: from 1 Jan to 31 Mar 2027 old and new are both valid, and from 1 Apr 2027 only the new design is used.",
  OESD_C2_2026: "ÖSD Zertifikat C2: new rules from 1 Aug 2026, with four modules of 40 points each and a pass mark of 24 of 40 per module.",
  DTZ_2026: "DTZ: a stricter B1 rule applies from 1 Nov 2026 (Sprechen B1 + one written part B1 + the other written part at least A2).",
} as const;

/** the pass rule for a Goethe level */
export function goethePassRule(level: string): PassRule {
  if (level === "A1") return PASS_RULES.GOETHE_A1;
  if (level === "A2") return PASS_RULES.GOETHE_A2;
  return PASS_RULES.GOETHE_B1_C2;
}

/** true where a per-module 60 % verdict IS the official pass rule (Goethe B1–C2 only) */
export const goetheIsModular = (level: string) => !(level === "A1" || level === "A2");
