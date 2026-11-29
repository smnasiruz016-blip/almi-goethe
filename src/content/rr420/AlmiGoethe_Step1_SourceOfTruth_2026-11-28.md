# AlmiGoethe — Step 1: Source of Truth (official Goethe facts) — 28 Nov 2026

**Source:** Goethe-Institut, *Durchführungsbestimmungen*, each dated **"Stand: 1. September 2025"**. The owner downloaded them from goethe.de on 28 Nov 2026; beta-g read them with pdftotext. The B1 file came three times under different names; all three are byte-identical (md5 d77b6ffb…).
**Live baseline:** `DB_GOETHE_EXPORT.json`, 28 Nov 2026. GoetheItem: 395 items, all active. ExamItem: 850 items, 640 active.

## Official structure (from the Durchführungsbestimmungen)

| Level | Listening (Hören) | Reading (Lesen) | Writing (Schreiben) | Speaking (Sprechen) | Pass rule |
|---|---|---|---|---|---|
| **A1** (Start Deutsch 1) | Teil 1–3, about 20 min, max 15 points | Teil 1–3, 25 min, max 15 points | Teil 1: max 5 points (1 or 0 per answer). Teil 2: max 10 points, two raters. 20 min | Group of up to 4, 15 min, **no preparation**. Teil 1: introduce yourself (3 points). Teil 2: ask and answer (6 points). Teil 3: requests (6 points) | All parts × 1.66 = 100 (75 written + 25 oral). Pass = 60. Below 35 in the written part means the oral part cannot lift the total to 60 |
| **A2** | Teil 1–4, about 30 min, 20 items | Teil 1–4, 30 min, 20 items | Teil 1 and 2, 30 min | Pair, 15 min, **no preparation**. Teil 1 about 3 min (questions on cards). Teil 2 about 3 min per person (talk about your life). Teil 3 about 5 min (plan together) | Pass = 60 in total, with at least 45 in the written part and at least 15 in the oral part |
| **B1** | Teil 1–4, about 40 min, 30 items | Teil 1–5, 65 min, 30 items | Teil 1–3, 60 min, max 100 | Pair, about 15 min, 15 min preparation. Teil 1 about 2–3 min (plan together). Teil 2 about 3–4 min per person (presentation). Teil 3 about 1–2 min per person (feedback and question) | Modules are scored separately; each module out of 100, pass = 60. Lesen/Hören: points × 3.33 |
| **B2** | Teil 1–4, about 40 min, 30 items | Teil 1–5, 65 min, 30 items | Teil 1–2, 75 min, max 100 | Pair, about 15 min, with preparation. Teil 1 about 4 min per person (presentation). Teil 2: discussion of a controversial topic | Each module out of 100, pass = 60 |
| **C1** | Teil 1–4, about 40 min, 30 items | Teil 1–4, 65 min, 30 items | Teil 1–2, 75 min, max 100 | Pair, about 20 min (an individual exam takes about 15 min), 20 min preparation. Teil 1 about 7 min per person (presentation, then questions). Teil 2 about 5 min (discussion of a controversial topic) | Each module out of 100, pass = 60. Lesen/Hören: points × 3.33 |
| **C2** (GDS) | Teil 1–3, about 35 min, max 100 | Teil 1–4, 80 min, max 100 | Teil 1: 10 answers worth 2/1/0 points (max 20). Teil 2: a choice of 2 free topics, max 20 × 4 = 80. 80 min | **Individual** exam, about 15 min, with 15 min preparation. Teil 1 Produktion (about 5 min): talk on a chosen topic from notes, then questions. Teil 2 Interaktion (about 5 min): pro/contra discussion with the examiner. (Teil 1 + Teil 2) × 2.5 | Each module out of 100, pass = 60 |

Grades for every level: 100–90 sehr gut · 89–80 gut · 79–70 befriedigend · 69–60 ausreichend · 59–0 nicht bestanden.

**Still needed from goethe.de:**
- (all six Durchführungsbestimmungen are now received, A1–C2)
- the **Modellsatz / Übungssatz** for each level. These give the items in each Teil and the word counts for Schreiben, which the Durchführungsbestimmungen leave out.

## Live AlmiGoethe against the real exam (first look)

- Each level has **16 items per module**, built from generic task types (DETAIL, TRUE_FALSE, MATCHING, GLOBAL, MESSAGE, LETTER, ESSAY, ASK_ANSWER, PRESENT, DISCUSS). **No item is built as a real Teil.** Pack 1 is the exception: its 11 B1 items (Aufgabe 1.1–3.2, Sprechen Teil 1–3) were added on 8 Nov.
- The real exam has **15–30 scored items per Lesen/Hören module per paper**. Live holds about one paper's worth of questions per level.
- **Missing task shapes:**
  - A1 Schreiben Teil 1 (a form, 5 points);
  - A1 Sprechen Teil 3 (requests);
  - A2 Sprechen Teil 2 (talk about your life) and Teil 3 (plan together);
  - B1 Sprechen Teil 1 (plan together), with only Pack 1's single item.
- **Audio:** Hören audio is made on demand with the paid OpenAI `tts-1`, and nothing is stored. → Free Edge German voices, pre-rendered.
- **Model answers:** none in the live bank. Only Pack 1 B1 has them, in the factory file.
- **The other 8 exams** (ExamItem, 640 active): TestDaF, telc B1/B2/C1H, DTZ, Einbürgerungstest, DSH, ÖSD B1. Their listening has no audio at all; the learner is shown the transcript. To be checked against their own official sources (the DSH Rahmenordnung is received).

## Extra official facts from the C2 page (goethe.de, Goethe-Institut Germany; the owner copied it on 28 Nov 2026)
- The C2 Speaking module is an **individual** exam.
- **C2 Writing Teil 2:** the learner chooses 1 of 4 topics: 2 general topics, plus 1 topic on each of the 2 books on the official reading list ("Literaturliste"). The literature tasks are developed with LMU München.
- **C2 Writing Teil 1:** rewriting parts of a short presentation.
- **Price in Germany** (exam dates Dec 2026 to Jan 2027): EUR 359 for all modules, EUR 139 for a single module. Exams are exempt from VAT. **Prices differ by country and centre**, so a product page may quote them only with the country and the date checked.
- The C2 certificate gives access to any German-speaking university, under the framework regulations (RO-DT).
- The page also links *"Prüfungsziele / Testbeschreibung"* (exam objectives and test description, PDF). That document describes each Teil.

## C2 literature list (official "Literaturliste", Stand Dezember 2025)
- Writing Teil 2 offers 4 topics: 2 general topics (1, 2) and 2 literature topics (3, 4). To take a literature topic, the candidate must first have read at least one of that year's titles.
- **2026:** Wolf Haas, *Junger Mann*; Daniela Krien, *Die Liebe im Ernstfall*.
- **2027:** Kirsten Boie, *Dunkelnacht*; Michael Köhlmeier, *Frankie*.
- **AlmiGoethe rule:**
  - AlmiGoethe may name the titles and explain how the literature option works.
  - AlmiGoethe never reproduces or summarizes the novels' text.
  - C2 Writing Teil 2 practice uses the **general** topics. A literature-topic model answer is out of scope (copyright).
- The owner's 8 "Prüfungsordnung" uploads are one file (md5 2d75adf4…). Durchführungsbestimmungen C1 = md5 903ebf80…, C2 = f8117306….

## Items, times and word counts for each Teil (from the official Modellsätze / Übungssatz, read 28 Nov 2026)
Only counts and shapes are recorded here. No sentence, question or text from these sets goes into AlmiGoethe.

**A2** (Modellsatz Erwachsene, Vs5.1_050525): Lesen and Hören are scored out of 20, then × 1.25 to give 25 each.

| Module | Teil 1 | Teil 2 | Teil 3 | Teil 4 |
|---|---|---|---|---|
| Lesen (30 min) | 5 items, a/b/c | 5 items, a/b/c (one text) | 5 items, a/b/c | 5 items, match situations to ads a–f |
| Hören (about 30 min) | 5 items, a/b/c | 5 items, match to pictures a–i | 5 items, a/b/c | 5 items, Ja/Nein |
| Schreiben (30 min) | message, **20–30 words** | e-mail, **30–40 words** | — | — |

**B1** (Modellsatz Erwachsene):

| Module | Teil 1 | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
|---|---|---|---|---|---|
| Lesen (65 min) | 6, richtig/falsch (10 min) | 6, a/b/c (20 min) | 7, matching (10 min) | 7, Ja/Nein (15 min) | 4, a/b/c (10 min) |
| Hören (40 min) | 10, R/F + a/b/c | 5, a/b/c | 7, R/F | 8, matching | — |
| Schreiben (60 min) | e-mail, **~80 words** (20 min) | forum opinion, **~80 words** (25 min) | formal e-mail, **~40 words** (15 min) | — | — |
| Sprechen (15 min prep) | plan together, 4 points, ~3 min | present a topic, 5 slides, ~3 min | feedback + a question, ~2 min | — | — |

**B2** (Modellsatz Erwachsene, Vs1.5_160426):

| Module | Teil 1 | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
|---|---|---|---|---|---|
| Lesen (65 min) | 9, matching (18 min) | 6, a/b/c (12 min) | 6, matching (12 min) | 6, matching opinions (12 min) | 3, matching (6 min) |
| Hören (40 min) | 10 (5 R/F + 5 a/b/c) | 6, a/b/c | 6, matching | 8, a/b/c (a talk) | — |
| Schreiben (75 min) | opinion, **~150 words** (50 min) | message, **~100 words** (25 min) | — | — | — |
| Sprechen | talk on a chosen topic, ~4 min per person, then questions | discussion of a controversial topic, ~5 min | — | — | — |

B2 Lesen Teil 1 = 30 − (6+6+6+3) = 9, worked out from the total of 30 items in the Durchführungsbestimmungen.

**C2** (Übungssatz 01):
- Lesen: Teil 1 25 min (items 1–10, a/b/c/d), Teil 2 20 min, Teil 3 25 min, Teil 4 10 min.
- Hören: Teil 1 ~12 min, Teil 2 ~5 min, Teil 3 ~18 min (items 21–30, a/b/c).
- Schreiben: Teil 1 20 min (10 gaps). Teil 2 60 min, **~350 words** (a letter to the editor, or a book review on the literature option).
- Sprechen: Teil 1 ~10 min, Teil 2 ~5 min.
- *The items in C2 Lesen Teil 2–4 and Hören Teil 1–2 still have to be counted.*

**C1** (current "C1 modular" Modellsatz, Vs0.2, received 28 Nov 2026). It matches the 2025 Durchführungsbestimmungen. The older "Testbeschreibung C1" the owner also sent describes the **old** format and is **not** used.

| Module | Teil 1 | Teil 2 | Teil 3 | Teil 4 |
|---|---|---|---|---|
| Lesen (65 min, 30 items) | 8, gap text with 4-option choices, popular-science article (10 min) | 7, a/b/c, magazine article (20 min) | 8, insert 8 sentences into a commentary or report (20 min) | 7, match statements to 5 (popular-)science pieces (15 min) |
| Hören (about 40 min, 30 items) | 6, match statements to sections of a podcast (review) | 9, a/b/c, interview with an expert | 8, a/b/c, radio discussion with 3 people | 7, a/b/c, a talk |
| Schreiben (75 min) | forum contribution, **~230 words**, 4 language functions (50 min) | (semi-)formal e-mail, **~120 words**, 4 language functions (25 min) | — | — |
| Sprechen (about 20 min per pair, plus preparation) | a talk on a chosen topic from notes, then questions | a free discussion of a controversial question, with a short input text and 4 points | — | — |

**A1** (Start Deutsch 1 Modellsatz, received 28 Nov 2026):

| Module | Teil 1 | Teil 2 | Teil 3 |
|---|---|---|---|
| Hören (about 20 min) | 6 items, a/b/c, each text heard twice | 4 items, richtig/falsch, heard once | 5 items, a/b/c |
| Lesen (about 25 min) | 5 items, R/F on two short texts | 5 items, choose a/b (ads/web pages) | 5 items, R/F on notices |
| Schreiben (about 20 min) | a form with **5 missing details** | short message, **~30 words** | — |
| Sprechen (about 15 min, group, no preparation) | introduce yourself | ask for and give information (word cards) | make requests and respond (picture cards) |

*(The A1 Lesen Teil 2 = a/b and Teil 3 = R/F answer shapes were checked against the Modellsatz instructions.)*

## C2 item counts (counted from c2-uebungssatz.pdf on 29 Nov 2026, counts and shapes only, no text taken)
| Module | Teil 1 | Teil 2 | Teil 3 | Teil 4 |
|---|---|---|---|---|
| Lesen (80 min, 30 items) | 10, a/b/c/d comprehension questions on a commentary (25 min) | 6, match statements to text sections 11-16; 9 statements: 1 example + 6 + 2 unused (20 min) | 6, insert removed sections into a reportage (17-22); 1 example + 1 unused (25 min) | 8, match statements 23-30 to 4 ads a-d (10 min) |
| Hören (~35 min, 30 items) | 15, Ja/Nein: 5 radio excerpts x 3 statements, heard once (~12 min) | 5 (16-20), opinion by Person 1 / Person 2 / beide, conversation of two friends, once (~5 min) | 10 (21-30), a/b/c, interview (~18 min) | — |
| Schreiben (80 min) | rewrite 10 marked passages of a short presentation using a given fixed word (20 min) | choose 1 of 4 topics (2 general + 2 literature), ~350 words, e.g. e-mail to an editorial team reacting to 3 discussion statements (60 min) | — | — |
| Sprechen (individual, ~15 min + 15 min prep) | Produktion: choose 1 of 2 topics, talk ~5 min, then questions (~10 min total) | Interaktion: choose 1 of 2 topics, discussion with the examiner (~5 min) | — | — |
