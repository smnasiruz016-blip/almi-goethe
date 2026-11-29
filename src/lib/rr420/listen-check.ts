/**
 * RR-420 GZ-06 · the listen check's judgement (the RR-418/RR-419 pattern, in German). Offline faster-whisper (model "small", CPU, no
 * network) wrote down what each clip actually SAYS (scripts/rr420/transcripts.json); this compares it with the text the clip was
 * meant to say. A clip passes when the transcript contains at least LISTEN_MIN_RECALL of the script's words, in order, AND no run
 * of more than LISTEN_MAX_GAP script words is missing (RR-420: the free voice service once returned 7 cut-off clips; a cut-off line
 * in a long dialogue could still reach 85 % recall, but it leaves a long run of missing words).
 *
 * Normalisation, the same on both sides: lower case; ß = ss; punctuation and hyphens do not count; numbers count as words, so a
 * transcript's "19,90 €" meets a script's "neunzehn Euro neunzig" as far as the words allow ("19" → "neunzehn", "€" → "euro").
 * Everything else must be heard. Pure, so the offline test can re-run it.
 */
export const LISTEN_MIN_RECALL = 0.85;

const ONES = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const TENS = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];

/** a whole number (0 – 999 999) as one German word, as the scripts spell it ("einundzwanzig", "zweitausendfünfhundert") */
export function deNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) return String(n);
  if (n < 20) return ONES[n];
  if (n < 100) { const o = n % 10, t = Math.floor(n / 10); return o ? `${o === 1 ? "ein" : ONES[o]}und${TENS[t]}` : TENS[t]; }
  if (n < 1000) { const h = Math.floor(n / 100), r = n % 100; return `${h === 1 ? "ein" : ONES[h]}hundert${r ? deNumber(r) : ""}`; }
  const k = Math.floor(n / 1000), r = n % 1000;
  return `${k === 1 ? "ein" : deNumber(k)}tausend${r ? deNumber(r) : ""}`;
}

/** a number as the scripts say it: a phone/code number (leading 0, or 5+ digits) digit by digit, any other number as one word */
const sayNumber = (d: string) => (/^0\d|^\d{5,}$/.test(d) ? d.split("").map((c) => ONES[Number(c)]).join(" ") : deNumber(Number(d)));

export function listenWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[’‘`´]/g, "'")
    .replace(/€/g, " euro ")
    .replace(/%/g, " prozent ")
    // "0171-345-689" or "0171 345 689": one phone number (it starts with 0), said digit by digit
    .replace(/\b0\d+(?:[ \-–/]\d+)+/g, (m) => m.replace(/[ \-–/]/g, ""))
    .replace(/(\d)[-–/](?=\d)/g, "$1")
    .replace(/(\d)[:.,](\d)/g, "$1 $2")
    .replace(/([a-zäöü])(\d)/g, "$1 $2") // "A7", "B12": a letter, then the number
    .replace(/(\d)([a-zäöü])/g, "$1 $2")
    .replace(/[^a-z0-9äöüéèàçñ\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (/^\d+$/.test(w) ? sayNumber(w).replace(/ß/g, "ss").split(" ") : [w]));
}

/** the longest common subsequence of the script's words and the heard words, and the longest run of script words NOT heard */
function align(a: string[], b: string[]): { matched: number; longestGap: number } {
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  const hit = new Array<boolean>(a.length).fill(false);
  for (let i = a.length, j = b.length; i > 0 && j > 0; ) {
    if (a[i - 1] === b[j - 1]) { hit[i - 1] = true; i--; j--; } else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--;
  }
  let gap = 0, run = 0;
  for (const h of hit) { run = h ? 0 : run + 1; gap = Math.max(gap, run); }
  return { matched: dp[a.length][b.length], longestGap: gap };
}

/** the longest run of script words a clip may miss: more than this is a cut-off line, not a transcriber's slip */
export const LISTEN_MAX_GAP = 6;

export function judgeClip(script: string, heard: string): { ok: boolean; recall: number; longestGap: number } {
  const want = listenWords(script);
  const got = listenWords(heard);
  if (!want.length) return { ok: false, recall: 0, longestGap: 0 };
  const { matched, longestGap } = align(want, got);
  const recall = matched / want.length;
  return { ok: recall >= LISTEN_MIN_RECALL && longestGap <= LISTEN_MAX_GAP, recall: Math.round(recall * 1000) / 1000, longestGap };
}
