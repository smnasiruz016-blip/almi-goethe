// @ts-nocheck -- playwright-core is NOT a dependency of this repo (it is loaded from PLAYWRIGHT_CORE at run time), so this local-only
// tool is not type-checked; the build must not depend on it.
// RR-420 · the real browser check on a LOCAL build (never production): desktop 1280 px and mobile 430 px, for one Lesen and one Hören
// Modelltest per level, one Schreiben and one Sprechen page. Per page: the shape (Teile and items on the page = the official shape),
// the audio (a clip loads as audio/mpeg and plays), no key before submit (the page HTML holds no key and no WARUM), the result after
// submit. Screenshots to C:\Projects\_handoffs\RR420_screenshots\. Needs a running `next start` (BASE) and a session token (TOKEN).
//   PLAYWRIGHT_CORE=<path to playwright-core> CHROME=<chrome.exe> BASE=http://localhost:3420 TOKEN=… npx tsx scripts/rr420/browser-check.mts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CONTENT, SHAPES, buildModelltest, mtId, type Level, type ModuleKey } from "../../src/lib/rr420/content";

const pw = await import(pathToFileURL(join(process.env.PLAYWRIGHT_CORE!, "index.js")).href);
const chromium = pw.chromium ?? pw.default.chromium; // a CommonJS package: its exports sit on `default`
const BASE = process.env.BASE ?? "http://localhost:3420";
const OUT = "C:\\Projects\\_handoffs\\RR420_screenshots";
mkdirSync(OUT, { recursive: true });
const rows: string[] = [];
let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = "") => { ok ? pass++ : fail++; const l = `${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`; rows.push(l); console.log(l); };

const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
for (const vp of [{ name: "desktop", width: 1280, height: 900 }, { name: "mobile430", width: 430, height: 932 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  await ctx.addCookies([{ name: "almi_goethe_session", value: process.env.TOKEN!, url: BASE }]);
  const page = await ctx.newPage();
  for (const level of ["A1", "A2", "B1", "B2", "C1", "C2"] as Level[]) {
    for (const module of ["lesen", "hoeren"] as ModuleKey[]) {
      const n = vp.name === "desktop" ? 1 : 2; // a different test on mobile, so 2 of 5 tests per level are seen
      const p = buildModelltest(level, module, CONTENT.levels[level].tests[n - 1]);
      const tag = `${vp.name}-${level}-T${n}-${module}`;
      await page.goto(`${BASE}/practice/modelltests`);
      await page.click(`[data-testid="open-${mtId(level, module, n)}"]`);
      await page.waitForSelector('[data-testid="modelltest"]');
      const teile = await page.$$eval("[data-teil]", (els) => els.map((e) => e.querySelectorAll("[data-item]").length));
      check(`${tag} shape on the page`, teile.join("/") === SHAPES[level][module].join("/"), `${teile.join("/")} (official ${SHAPES[level][module].join("/")})`);
      const html = await page.content();
      // the WHOLE WARUM (a WARUM often quotes the task text, e.g. an ad, so its first words may rightly be on the page)
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
      const leakedWhy = p.teile.flatMap((t) => t.items).filter((i) => i.why.length > 25 && (html.includes(i.why) || html.includes(esc(i.why))));
      const leakedScript = module === "hoeren" && p.teile.some((t) => t.texts.some((x) => html.includes(x.body.split("\n")[0].slice(0, 40))));
      check(`${tag} no key before submit`, !/"answer"|\\"answer\\"|"why"|\\"why\\"/.test(html) && leakedWhy.length === 0 && !leakedScript, `${leakedWhy.length} WARUM, script ${leakedScript ? "LEAKED" : "absent"}`);
      if (module === "hoeren") {
        const resp = page.waitForResponse((r) => r.url().includes("/audio/goethe/") && r.status() === 200);
        await page.click('[data-testid="play-1-0"]');
        const r = await resp;
        const type = r.headers()["content-type"] ?? "";
        const len = Number(r.headers()["content-length"] ?? (await r.body()).length);
        await page.waitForFunction(() => /play[s]? left|No plays left/.test(document.querySelector('[data-teil="1"]')?.textContent ?? ""), null, { timeout: 15000 });
        const label = await page.$eval('[data-teil="1"]', (e) => (e.textContent ?? "").match(/(\d of \d plays? left|No plays left)/)?.[0] ?? "");
        check(`${tag} audio plays`, /audio\/mpeg/.test(type) && len > 5000 && /left/.test(label), `${type}, ${len} bytes, "${label}"`);
      }
      await page.screenshot({ path: join(OUT, `${tag}-1-before.png`), fullPage: vp.name === "desktop" });
      // answer every item with its key, except the first (left wrong on purpose), then submit
      const items = p.teile.flatMap((t) => t.items.map((i) => ({ i, t })));
      for (const [k, { i, t }] of items.entries()) {
        const v = k === 0 ? (i.kind === "MATCH" ? t.letters.find((l) => l !== i.answer)! : i.kind === "RF" ? (i.answer === "R" ? "F" : "R") : i.kind === "JN" ? (i.answer === "Ja" ? "Nein" : "Ja") : i.options!.find((o) => o.id !== i.answer)!.id) : i.answer;
        const box = page.locator(`[data-item="${i.id}"]`);
        if (i.kind === "MATCH") await box.locator("select").selectOption(v);
        else await box.locator(`input[value="${v}"]`).check();
      }
      await page.click('[data-testid="submit-modelltest"]');
      await page.waitForSelector('[data-testid="modelltest-review"]', { timeout: 30000 });
      const head = await page.textContent('[data-testid="modelltest-review"] h2');
      const total = items.length;
      const warum = await page.locator('[data-testid="modelltest-review"] >> text=Warum:').count();
      check(`${tag} result after submit`, (head ?? "").includes(`${total - 1}/${total} correct`) && warum === total, `"${head?.trim()}", ${warum} WARUM shown`);
      await page.evaluate(() => { const e = document.querySelector('[data-testid="modelltest-review"]'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 200); });
      await page.screenshot({ path: join(OUT, `${tag}-2-after.png`), fullPage: vp.name === "desktop" });
    }
  }
  // one Schreiben page and one Sprechen page (a different one on mobile)
  for (const [url, kind] of (vp.name === "desktop" ? [["/practice/pack/b1/schreiben/b1-s-1-4", "schreiben"], ["/practice/pack/a2/sprechen/a2-sp-t3-mt2", "sprechen"]] : [["/practice/pack/c2/schreiben/c2-s-1-1", "schreiben"], ["/practice/pack/c1/sprechen/c1-sp-t1-mt3", "sprechen"]]) as [string, string][]) {
    const tag = `${vp.name}-${url.split("/").pop()}`;
    await page.goto(`${BASE}${url}`);
    await page.waitForSelector('[data-testid="pack-task"]');
    const before = await page.content();
    check(`${tag} no model answer before submit`, !/AlmiGoethe model answer \(estimate\), not an official Goethe-Institut rating/.test(await page.locator("main").innerText().catch(() => before)) || (await page.locator('[data-testid="pack-model"]').count()) === 0, "");
    if (url.includes("c2-s")) check(`${tag} C2 lines shown`, (await page.locator('[data-testid="c2-literature"]').count()) === 1 && (await page.locator('[data-testid="self-check"]').count()) === 1);
    await page.screenshot({ path: join(OUT, `${tag}-1-before.png`), fullPage: vp.name === "desktop" });
    if (kind === "schreiben" && url.includes("c2-s-1")) await page.locator('input[name="r0"]').fill("Bei der Erfindung des Laufrads zu Beginn des 19. Jahrhunderts");
    else if (kind === "schreiben") await page.locator('textarea[name="answer"]').fill("Liebe Maria, ich habe eine neue Stelle in einem Hotel. Ich bin sehr zufrieden. Wollen wir uns am Samstag treffen? Viele Grüße");
    else await page.locator('input[name="spoken"]').check();
    await page.click('[data-testid="submit-pack"]');
    await page.waitForSelector('[data-testid="pack-model"]', { timeout: 30000 });
    const m = await page.locator('[data-testid="pack-model"]').innerText();
    check(`${tag} model answers after submit, labelled`, m.includes("AlmiGoethe model answer (estimate), not an official Goethe-Institut rating") && m.length > 300, `${m.length} chars`);
    await page.evaluate(() => { const e = document.querySelector('[data-testid="pack-model"]'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 120); });
    await page.screenshot({ path: join(OUT, `${tag}-2-after.png`), fullPage: vp.name === "desktop" });
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, "browser-check.txt"), rows.join("\n") + `\nbrowser check: ${pass} pass, ${fail} fail\n`);
console.log(`browser check: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
