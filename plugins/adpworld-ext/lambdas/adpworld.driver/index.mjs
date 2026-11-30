import { fileName, isSignIn, keyOf, newestFirst, payslipsInJson, payslipsInLinks } from "./adp.mjs";

/**
 * ADP World's scraper (a driver: it runs with the account's automation Chrome, where you signed in yourself). event.tool:
 *   payslips { payslipUrl, signinUrl, skip, launch } -> { files: [{ id, name, mime, base64 }], ok, message, found, probe }
 *       ADP World opened in a fresh tab; the payslips found in what the page loads (its JSON) and in its links (every frame); each one not in
 *       `skip` downloaded with your sign-in (only real PDFs); the tab closed. Nothing in ADP changes.
 *   probe { payslipUrl, launch } -> what the page shows: its address, frames, the JSON it loaded, its links — to mend this scraper.
 * Not signed in: an error that says so (the flow shows the sign-in notice) and the sign-in page left open in the automation Chrome.
 */

const WAIT_MS = 45_000;
const MAX_FILES = 24;
const MAX_BYTES = 15 * 1024 * 1024;

export async function handler(event0, context) {
  const shared = /^adpworld_/.test(String(event0?.tool ?? ""));
  const event = shared ? { ...(event0.args ?? {}), tool: String(event0.tool).replace(/^adpworld_/, "") } : (event0 ?? {});
  const tool = String(event.tool ?? "payslips");
  if (tool !== "payslips" && tool !== "probe") throw new Error(`Unknown tool "${tool}" (payslips, probe).`);
  return context.chrome.withTabLock("ADP World", `adpworld_${tool}`, () => read(event, context, tool === "probe"));
}

async function read(event, context, probeOnly) {
  const payslipUrl = String(event.payslipUrl || "https://adpworld.adp.com/ADPWorld/");
  const signinUrl = String(event.signinUrl || "https://online.emea.adp.com/signin/v1/?APPID=ADPworld&productId=d3012000-a7b7-6167-e053-f282530b58ef");
  const launch = event.launch === true || event.launch === "true";
  const skip = new Set(Array.isArray(event.skip) ? event.skip.map(String) : []);
  const log = (m) => context.log?.(`[adpworld] ${m}`);
  const browser = await context.chrome.connect({ launchUrls: launch ? [payslipUrl] : [] });
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  let keepOpen = false;
  // What the page loads: its JSON (the payslip list of ADP's apps is usually one of these).
  const bodies = [];
  page.on("response", async (r) => {
    try {
      const type = r.headers()["content-type"] ?? "";
      if (!/json/i.test(type) || bodies.length >= 60) return;
      const text = await r.text();
      if (text.length > 2_000_000) return;
      bodies.push({ url: r.url(), body: JSON.parse(text) });
    } catch {
      // (not JSON after all, or gone)
    }
  });
  try {
    await page.goto(payslipUrl, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch((e) => log(`opening: ${e.message}`));
    // Settle: ADP's apps load in steps (a shell, then frames, then the list) — wait until nothing new comes for a while, or the time is up.
    const until = Date.now() + WAIT_MS;
    let last = -1;
    let quiet = 0;
    while (Date.now() < until) {
      if (isSignIn(page.url())) break;
      await page.waitForTimeout(1500);
      const now = bodies.length + page.frames().length;
      quiet = now === last ? quiet + 1 : 0;
      last = now;
      if (quiet >= 4 && Date.now() > until - WAIT_MS + 12_000) break;
    }
    if (isSignIn(page.url())) {
      // (left open on the sign-in, in front: you sign in there, then sync again)
      keepOpen = true;
      if (!/online\.[a-z]+\.adp\.com\/signin/i.test(page.url())) await page.goto(signinUrl, { waitUntil: "domcontentloaded" }).catch(() => undefined);
      await page.bringToFront().catch(() => undefined);
      throw new Error(`ADP World: please sign in in the automation Chrome (${signinUrl}) — then sync again.`);
    }
    // The links of every frame (ADP shows its documents in frames).
    const links = [];
    for (const f of page.frames()) {
      try {
        links.push(
          ...(await f.$$eval("a[href], [data-href], [data-url]", (els) =>
            els.slice(0, 2000).map((e) => ({ href: e.href || e.getAttribute("data-href") || e.getAttribute("data-url") || "", text: (e.textContent || "").trim().slice(0, 200), title: e.getAttribute("title") || "", aria: e.getAttribute("aria-label") || "" })),
          )),
        );
      } catch {
        // (a frame from elsewhere, or gone)
      }
    }
    const absLinks = links.map((l) => {
      try {
        return { ...l, href: new URL(l.href, page.url()).href };
      } catch {
        return l;
      }
    });
    const probe = {
      url: page.url(),
      title: await page.title().catch(() => ""),
      frames: page.frames().map((f) => f.url()).filter((u) => u && u !== "about:blank").slice(0, 20),
      json: bodies.map((b) => ({ url: b.url.slice(0, 200), keys: Object.keys(Array.isArray(b.body) ? (b.body[0] ?? {}) : b.body ?? {}).slice(0, 15) })).slice(0, 40),
      links: absLinks.filter((l) => l.text || l.title).slice(0, 80).map((l) => ({ href: l.href.slice(0, 200), text: (l.text || l.title).slice(0, 80) })),
    };
    if (probeOnly) return { probe };
    const found = newestFirst([...payslipsInJson(bodies, page.url()), ...payslipsInLinks(absLinks)].filter((c) => c.url));
    const files = [];
    let n = 0;
    for (const c of found) {
      const id = keyOf(c);
      if (skip.has(id) || files.length >= MAX_FILES) continue;
      n++;
      try {
        // (with your sign-in: the page's cookies go along)
        const r = await ctx.request.get(c.url, { timeout: 60_000 });
        const buf = await r.body();
        const pdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
        if (!r.ok() || !pdf || buf.length > MAX_BYTES) {
          log(`${c.url}: ${r.status()} ${pdf ? "" : "not a PDF"}`);
          continue;
        }
        files.push({ id, name: fileName(c.month, c.title, n), mime: "application/pdf", base64: buf.toString("base64") });
      } catch (e) {
        log(`${c.url}: ${e.message}`);
      }
    }
    const de = String(context.language ?? "").startsWith("de");
    if (!found.length)
      return {
        ok: false,
        files,
        found: 0,
        probe,
        message: de
          ? "ADP World ist offen, aber keine Gehaltsabrechnung wurde erkannt — der Scraper (adpworld.driver) muss an die Seite angepasst werden (siehe probe)."
          : "ADP World is open, but no payslip was recognised — the scraper (adpworld.driver) needs to be fitted to the page (see probe).",
      };
    return {
      ok: true,
      files,
      found: found.length,
      message: de ? `${files.length} neue Gehaltsabrechnung(en) geholt (${found.length} gefunden).` : `${files.length} new payslip(s) taken (${found.length} found).`,
    };
  } finally {
    if (!keepOpen) await page.close().catch(() => undefined);
    // (only lets go of Chrome — it keeps running)
    await browser.close().catch(() => undefined);
  }
}
