// An MCP server (stdio) for an agent on a test system: the QA browser Zeff keeps open (ZEFF_BROWSER_CDP — signed in to the CMS,
// sending the site's HTTP basic auth itself) used through tools instead of Playwright scripts the agent writes: open a page, read its
// text, find, click, fill, choose, press, list links and choices, take screenshots. One tab of its own, kept between calls (so a click
// works on the page opened before); the browser's other tabs are left alone and it is never closed. No password passes through here.
// Plain Node, no packages of its own: playwright-core is Zeff's (ZEFF_NODE_MODULES).
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import readline from "node:readline";

const VERSION = "1.0.0";
const NAV_TIMEOUT = 30_000;
const ACT_TIMEOUT = 10_000;
const TEXT_MAX = 6000;

const str = (d) => ({ type: "string", description: d });
const int = (d) => ({ type: "integer", description: d });
const bool = (d) => ({ type: "boolean", description: d });
const obj = (props, required = []) => ({ type: "object", properties: props, required, additionalProperties: false });

// ---- the browser

function playwright() {
  const roots = [process.env.ZEFF_NODE_MODULES, ...(process.env.NODE_PATH ?? "").split(path.delimiter)].filter(Boolean);
  for (const root of roots) {
    try {
      return createRequire(path.join(root, "_.js"))("playwright-core");
    } catch {
      // the next place
    }
  }
  throw new Error("Zeffs playwright-core nicht gefunden (ZEFF_NODE_MODULES fehlt) — das Plugin braucht ein neueres Zeff.");
}

let browser = null;
let page = null;

/** Its own tab in the QA browser — opened on first use, opened again when it (or the connection) is gone. */
async function tab() {
  if (!process.env.ZEFF_BROWSER_CDP) throw new Error("Kein QA-Browser (ZEFF_BROWSER_CDP fehlt): Diese Werkzeuge gehen nur in einem Schritt auf dem Testsystem, für den Zeff den QA-Browser offen hält.");
  if (!browser || !browser.isConnected()) {
    browser = await playwright().chromium.connectOverCDP(process.env.ZEFF_BROWSER_CDP, { timeout: NAV_TIMEOUT });
    page = null;
  }
  if (!page || page.isClosed()) {
    const context = browser.contexts()[0] ?? (await browser.newContext());
    page = await context.newPage();
    page.setDefaultTimeout(ACT_TIMEOUT);
    page.setDefaultNavigationTimeout(NAV_TIMEOUT);
  }
  return page;
}

/** An address: whole, or a path on the test system (ZEFF_TEST_URL) — else on the page open now. */
function address(url, p) {
  const base = process.env.ZEFF_TEST_URL || (p && p.url() !== "about:blank" ? p.url() : undefined);
  try {
    return new URL(String(url), base).toString();
  } catch {
    throw new Error(`Keine Adresse: ${url}${base ? "" : " (ein Pfad geht nur mit ZEFF_TEST_URL oder einer offenen Seite)"}`);
  }
}

const cut = (s, n = TEXT_MAX) => (s.length > n ? `${s.slice(0, n)}\n… (${s.length - n} Zeichen mehr — mit selector oder browser_find enger fassen)` : s);
const tidy = (s) => s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Open: the DOM is there (not every tracker loaded); then up to 5 s more for the load, which some sites never finish. */
async function open(p, url, wait) {
  const target = address(url, p);
  const res = await p.goto(target, { waitUntil: wait === "load" || wait === "networkidle" ? wait : "domcontentloaded" });
  if (!wait || wait === "domcontentloaded") await p.waitForLoadState("load", { timeout: 5000 }).catch(() => undefined);
  return res;
}

/** Where the page is, in a few lines: its address, title, headings. */
/** How long a key waits for the page it sent off (a search on a test system may take its time). */
const KEY_WAIT_MS = Number(process.env.ZEFF_BROWSER_KEY_WAIT_MS ?? 30000);

/**
 * What a key did: whether the page was loaded anew while it was pressed and a moment after — also a form sent by POST to the same
 * address (the address alone doesn't tell it) — and, without one, which element had the focus (Enter on the page's body sends nothing).
 * The press itself doesn't wait for the page (it would give up after 10 s and look like Enter did nothing): the new page is waited for
 * here, up to KEY_WAIT_MS — longer, it says the form was sent and the page still loads.
 */
async function keyOutcome(p, press) {
  const loads = [];
  const onRequest = (r) => {
    if (r.isNavigationRequest() && r.frame() === p.mainFrame()) loads.push(r.method());
  };
  let arrived;
  const navigated = new Promise((r) => (arrived = r));
  const onNavigated = (f) => {
    if (f === p.mainFrame()) arrived(true);
  };
  p.on("request", onRequest);
  p.on("framenavigated", onNavigated);
  let still = false;
  try {
    await press();
    await p.waitForTimeout(400);
    if (loads.length) {
      still = !(await Promise.race([navigated, new Promise((r) => setTimeout(() => r(false), KEY_WAIT_MS))]));
      if (!still) await p.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => undefined);
    } else await p.waitForLoadState("domcontentloaded", { timeout: 2500 }).catch(() => undefined);
  } finally {
    p.off("request", onRequest);
    p.off("framenavigated", onNavigated);
  }
  const how = `${loads.at(-1)}${loads.at(-1) === "POST" ? " — die Adresse kann gleich bleiben, die Ergebnisse sind trotzdem neu" : ""}`;
  if (still) return { loaded: true, line: `Abgeschickt (${loads.at(-1)}) — die neue Seite lädt nach ${Math.round(KEY_WAIT_MS / 1000)} s noch. Was unten steht, ist noch die alte Seite: gleich mit browser_text noch einmal ansehen.` };
  if (loads.length) return { loaded: true, line: `Die Seite wurde neu geladen (${how}).` };
  const focus = await p.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return "die Seite selbst (kein Feld hatte den Fokus)";
    return `<${e.tagName.toLowerCase()}${e.id ? ` id=${e.id}` : ""}${e.getAttribute("name") ? ` name=${e.getAttribute("name")}` : ""}>`;
  }).catch(() => "?");
  return { loaded: false, line: `Keine Seite geladen. Die Taste ging an: ${focus}.` };
}

async function where(p, res) {
  const heads = await p
    .$$eval("h1, h2, h3", (hs) => hs.map((h) => `${h.tagName.toLowerCase()} ${(h.textContent ?? "").replace(/\s+/g, " ").trim()}`).filter((x) => x.length > 3).slice(0, 30))
    .catch(() => []);
  return [`${res ? `${res.status()} ` : ""}${p.url()}`, `Titel: ${await p.title().catch(() => "")}`, ...(heads.length ? ["Überschriften:", ...heads.map((h) => `- ${h}`)] : [])].join("\n");
}

/**
 * The element a person means: by CSS selector, or by its name the ways a page gives it — for a click a button or link of that name
 * first, then a visible text; for a field its label, its placeholder, its name as a text box or search box. Only visible ones count
 * when there are any. Null: none at all.
 */
async function find(p, a, kind) {
  if (a.selector) {
    const all = p.locator(String(a.selector));
    const vis = all.filter({ visible: true });
    return (await vis.count()) ? vis.first() : (await all.count()) ? all.first() : null;
  }
  const t = String(a.text ?? "");
  if (!t) throw new Error("selector oder text angeben.");
  const exact = !!a.exact;
  const ways =
    kind === "field"
      ? [p.getByLabel(t, { exact }), p.getByPlaceholder(t, { exact }), p.getByRole("searchbox", { name: t, exact }), p.getByRole("textbox", { name: t, exact }), p.getByRole("combobox", { name: t, exact })]
      : [p.getByRole("button", { name: t, exact }), p.getByRole("link", { name: t, exact }), p.getByRole("button", { name: t }), p.getByRole("link", { name: t }), p.getByText(t, { exact })];
  for (const w of ways) {
    const vis = w.filter({ visible: true });
    if (await vis.count()) return vis.first();
  }
  for (const w of ways) if (await w.count()) return w.first();
  return null;
}

/** Why Playwright waited in vain — the line of its log that says it (something on top, not visible …), not only "Timeout". */
function why(e) {
  const msg = e instanceof Error ? e.message : String(e);
  // (Playwright's log comes with terminal colours)
  // eslint-disable-next-line no-control-regex
  const lines = msg.replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((l) => l.trim().replace(/^- /, ""));
  return lines.findLast((l) => /intercepts pointer events|not visible|not enabled|not stable|outside of the viewport|detached/.test(l)) ?? lines[0];
}

/**
 * A click as a person makes it: on a visible match (a hidden one first — the screen reader's "Suche starten" in a button — is passed
 * over; a hidden text in a visible button clicks the button). When something lies on top (a cookie banner, a sticky header) or it
 * won't become clickable: clicked in the page itself (the element's own click(), which submits a form like a real one) — and said so.
 * Returns a note, or "" when the click went as usual.
 */
async function click(p, a) {
  const target = await find(p, a, "click");
  if (!target) throw new Error(`Nichts gefunden für ${a.selector ? `„${a.selector}“` : `den Text „${a.text}“`} auf ${p.url()}.`);
  try {
    await target.click({ timeout: 4000 });
    return "";
  } catch (e) {
    const reason = why(e);
    // (in the page itself: the element — or the button, link … a hidden text sits in)
    const done = await target
      .evaluate((el) => {
        const hit = el.closest("button, a[href], [role=button], input[type=submit], input[type=button], label, summary") ?? el;
        hit.click();
        return `${hit.tagName.toLowerCase()}${hit.id ? `#${hit.id}` : ""}${hit.getAttribute("name") ? `[name=${hit.getAttribute("name")}]` : ""}`;
      })
      .catch(() => null);
    if (!done) throw new Error(`Klick ging nicht: ${reason}`);
    return `(Normaler Klick ging nicht — ${reason}. Im Seiten-Code auf ${done} geklickt.)`;
  }
}

// ---- the tools

const TOOLS = [
  {
    name: "browser_open",
    description:
      "Eine Seite im QA-Browser öffnen (angemeldet, Basic Auth schon dabei) — eine ganze Adresse oder ein Pfad auf dem Testsystem (/suche). Wartet, bis das Dokument da ist (nicht auf jeden Tracker). Gibt Status, Adresse, Titel und Überschriften; den Text liest browser_text.",
    inputSchema: obj({ url: str("Adresse oder Pfad"), wait: str("domcontentloaded (Standard), load oder networkidle") }, ["url"]),
    run: async (a) => {
      const p = await tab();
      return where(p, await open(p, a.url, a.wait));
    },
  },
  {
    name: "browser_text",
    description: "Der sichtbare Text der offenen Seite oder eines Elements (CSS-Selector) — gekürzt auf max Zeichen (Standard 6000).",
    inputSchema: obj({ selector: str("CSS-Selector (sonst die ganze Seite)"), max: int("höchstens so viele Zeichen") }),
    run: async (a) => {
      const p = await tab();
      const text = await p.locator(a.selector ? String(a.selector) : "body").first().innerText();
      return cut(tidy(text), Math.max(200, Math.min(Number(a.max) || TEXT_MAX, 30000)));
    },
  },
  {
    name: "browser_find",
    description: "Die Zeilen der offenen Seite, die den Text enthalten (Groß-/Kleinschreibung egal), mit einer Zeile davor und danach — um zu sehen, ob und wo etwas steht.",
    inputSchema: obj({ text: str("gesuchter Text") }, ["text"]),
    run: async (a) => {
      const p = await tab();
      const lines = tidy(await p.locator("body").innerText()).split("\n");
      const want = String(a.text).toLowerCase();
      const hits = [];
      lines.forEach((l, i) => {
        if (l.toLowerCase().includes(want)) hits.push(lines.slice(Math.max(0, i - 1), i + 2).join(" ⏎ "));
      });
      return hits.length ? `${hits.length} Treffer:\n${hits.slice(0, 40).map((h) => `- ${h}`).join("\n")}` : `„${a.text}“ steht nicht auf ${p.url()}.`;
    },
  },
  {
    name: "browser_click",
    description: "Auf ein Element klicken — per CSS-Selector oder sichtbarem Text (exact: genau dieser Text). Gibt danach Adresse und Überschriften.",
    inputSchema: obj({ selector: str("CSS-Selector"), text: str("sichtbarer Text"), exact: bool("Text genau so") }),
    run: async (a) => {
      const p = await tab();
      const said = await click(p, a);
      await p.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => undefined);
      return `${said ? `${said}\n` : ""}${await where(p)}`;
    },
  },
  {
    name: "browser_fill",
    description: "Ein Eingabefeld (CSS-Selector oder Beschriftung als text) mit einem Wert füllen; submit: danach Enter im Feld drücken — sagt, ob Enter die Seite neu lud (auch ein POST an dieselbe Adresse) oder nicht.",
    inputSchema: obj({ selector: str("CSS-Selector"), text: str("Beschriftung des Felds"), value: str("Wert"), submit: bool("danach Enter") }, ["value"]),
    run: async (a) => {
      const p = await tab();
      const el = await find(p, a, "field");
      if (!el) throw new Error(`Kein Feld gefunden für ${a.selector ? `„${a.selector}“` : `„${a.text}“ (Beschriftung, Platzhalter oder Name)`} auf ${p.url()} — browser_eval mit document.querySelectorAll('input') zeigt, welche es gibt.`);
      let note = "";
      try {
        await el.fill(String(a.value), { timeout: 4000 });
      } catch (e) {
        // (covered or not typeable as Playwright likes: the value set in the page, with the events a page listens to)
        const ok = await el
          .evaluate((x, v) => {
            x.value = v;
            x.focus();
            x.dispatchEvent(new Event("input", { bubbles: true }));
            x.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
          }, String(a.value))
          .catch(() => false);
        if (!ok) throw new Error(`Ausfüllen ging nicht: ${why(e)}`);
        note = `(Normales Ausfüllen ging nicht — ${why(e)}. Den Wert im Seiten-Code gesetzt.)\n`;
      }
      if (a.submit) {
        const k = await keyOutcome(p, () => el.press("Enter", { timeout: 4000, noWaitAfter: true }).catch(() => undefined));
        note += `Enter: ${k.line}\n`;
        // (Enter sent nothing — its form sent as a click on its button would; said, so a check of Enter isn't taken for passed)
        if (!k.loaded) {
          const sent = await keyOutcome(p, () => el.evaluate((x) => (x.form ? (x.form.requestSubmit(), true) : false)).catch(() => false));
          if (sent.loaded) note += "Enter hat das Formular NICHT abgeschickt — es wurde stattdessen wie mit seinem Knopf abgeschickt (requestSubmit).\n";
        }
      }
      return `${note}${await where(p)}`;
    },
  },
  {
    name: "browser_select",
    description: "In einer Auswahl (select) eine Option wählen — nach ihrem Text (label) oder Wert (value).",
    inputSchema: obj({ selector: str("CSS-Selector des select"), label: str("Text der Option"), value: str("Wert der Option") }, ["selector"]),
    run: async (a) => {
      const p = await tab();
      const chosen = await p.locator(String(a.selector)).first().selectOption(a.value !== undefined ? { value: String(a.value) } : { label: String(a.label ?? "") });
      return `Gewählt: ${chosen.join(", ")}\n${await where(p)}`;
    },
  },
  {
    name: "browser_press",
    description: "Eine Taste drücken (Enter, Escape, Tab, ArrowDown …) — auf einem Element (selector: dort hinein, z. B. Enter im Suchfeld) oder dem, was den Fokus hat. Sagt, ob die Seite danach neu geladen wurde (auch ein POST an dieselbe Adresse) und sonst, welches Element die Taste bekam.",
    inputSchema: obj({ key: str("Taste"), selector: str("CSS-Selector (optional)") }, ["key"]),
    run: async (a) => {
      const p = await tab();
      const k = await keyOutcome(p, () => (a.selector ? p.locator(String(a.selector)).first().press(String(a.key), { noWaitAfter: true }) : p.keyboard.press(String(a.key))));
      return `${a.key}: ${k.line}\n${await where(p)}`;
    },
  },
  {
    name: "browser_options",
    description: "Die Auswahlen (select) der Seite oder eines Bereichs mit ihren Optionen (Text = Wert) — z. B. welche Filter eine Suche anbietet.",
    inputSchema: obj({ selector: str("CSS-Selector eines Bereichs (optional)") }),
    run: async (a) => {
      const p = await tab();
      const scope = a.selector ? String(a.selector) : "body";
      const out = await p.locator(scope).first().evaluate((root) =>
        [...root.querySelectorAll("select")].map((s) => {
          const label = (s.labels?.[0]?.textContent ?? s.getAttribute("aria-label") ?? s.name ?? s.id ?? "").replace(/\s+/g, " ").trim();
          const opts = [...s.options].map((o) => `${o.textContent.replace(/\s+/g, " ").trim()} = ${o.value === "" ? "\"\"" : o.value}${o.selected ? " (gewählt)" : ""}`);
          return `${label || "(ohne Namen)"}${s.id ? ` #${s.id}` : s.name ? ` [name=${s.name}]` : ""}:\n${opts.map((o) => `  - ${o}`).join("\n")}`;
        }),
      );
      return out.length ? out.join("\n") : "Keine Auswahl (select) da.";
    },
  },
  {
    name: "browser_links",
    description: "Die Links der Seite (Text → Adresse), höchstens 100 — filter: nur die, deren Text oder Adresse das enthält.",
    inputSchema: obj({ filter: str("Teil von Text oder Adresse (optional)") }),
    run: async (a) => {
      const p = await tab();
      const all = await p.$$eval("a[href]", (as) => as.map((x) => [(x.textContent ?? "").replace(/\s+/g, " ").trim(), x.href]));
      const want = String(a.filter ?? "").toLowerCase();
      const links = all.filter(([t, h]) => !want || t.toLowerCase().includes(want) || h.toLowerCase().includes(want)).slice(0, 100);
      return links.length ? links.map(([t, h]) => `- ${t || "(ohne Text)"} → ${h}`).join("\n") : "Keine passenden Links.";
    },
  },
  {
    name: "browser_screenshot",
    description:
      "Ein Screenshot als PNG in die Datei (ganzer Pfad, z. B. im Screenshot-Ordner aus deinem Auftrag). Optional vorher url öffnen, clicks (CSS-Selectoren) der Reihe nach klicken, width für die Mobil-Ansicht (390), full_page für die ganze Seite, selector für nur ein Element.",
    inputSchema: obj(
      { file: str("ganzer Pfad der .png"), url: str("vorher öffnen (optional)"), clicks: { type: "array", items: { type: "string" }, description: "vorher klicken (CSS-Selectoren)" }, width: int("Breite in px (optional)"), full_page: bool("ganze Seite"), selector: str("nur dieses Element"), wait_ms: int("vorher so lange warten (optional)") },
      ["file"],
    ),
    run: async (a) => {
      const p = await tab();
      const file = String(a.file);
      if (!/\.png$/i.test(file) || !path.isAbsolute(file)) throw new Error("file: ein ganzer Pfad, der auf .png endet.");
      const before = p.viewportSize();
      if (a.width) await p.setViewportSize({ width: Number(a.width), height: before?.height ?? 900 });
      try {
        if (a.url) await open(p, a.url);
        for (const c of a.clicks ?? []) await click(p, { selector: String(c) });
        if (a.wait_ms) await p.waitForTimeout(Math.min(Number(a.wait_ms), 15000));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (a.selector) await p.locator(String(a.selector)).first().screenshot({ path: file });
        else await p.screenshot({ path: file, fullPage: !!a.full_page });
      } finally {
        if (a.width && before) await p.setViewportSize(before).catch(() => undefined);
      }
      return `Gespeichert: ${file} (${fs.statSync(file).size} Bytes) — ${p.url()}`;
    },
  },
  {
    name: "browser_eval",
    description: "Für das, was die anderen Werkzeuge nicht können: einen JavaScript-Ausdruck in der offenen Seite auswerten (z. B. document.querySelectorAll('.treffer').length) — das Ergebnis als JSON.",
    inputSchema: obj({ expression: str("JavaScript-Ausdruck") }, ["expression"]),
    run: async (a) => {
      const p = await tab();
      const v = await p.evaluate(String(a.expression));
      return cut(JSON.stringify(v, null, 1) ?? "undefined");
    },
  },
];

// ---- MCP over stdio

const send = (msg) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...msg })}\n`);

async function handle(m) {
  if (m.id === undefined || m.id === null) return; // (a notification)
  switch (m.method) {
    case "initialize":
      return send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "browser", version: VERSION } } });
    case "ping":
      return send({ id: m.id, result: {} });
    case "tools/list":
      return send({ id: m.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === m.params?.name);
      if (!tool) return send({ id: m.id, error: { code: -32602, message: `Unknown tool: ${m.params?.name}` } });
      try {
        const text = await tool.run(m.params?.arguments ?? {});
        return send({ id: m.id, result: { content: [{ type: "text", text: String(text) }], isError: false } });
      } catch (e) {
        const msg = why(e);
        // (the tab gone with an error: a fresh one next time)
        return send({ id: m.id, result: { content: [{ type: "text", text: `Fehler: ${msg}${page && !page.isClosed() ? `\nOffen: ${page.url()}` : ""}` }], isError: true } });
      }
    }
    default:
      return send({ id: m.id, error: { code: -32601, message: `Method not found: ${m.method}` } });
  }
}

// One call after the other: the tab is shared.
let queue = Promise.resolve();
readline
  .createInterface({ input: process.stdin })
  .on("line", (line) => {
    if (!line.trim()) return;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      return send({ id: null, error: { code: -32700, message: "Parse error" } });
    }
    queue = queue.then(() => handle(m)).catch((e) => send({ id: m.id ?? null, error: { code: -32603, message: e instanceof Error ? e.message : String(e) } }));
  })
  .on("close", async () => {
    // (only its own tab — the QA browser stays as it is)
    await page?.close().catch(() => undefined);
    process.exit(0);
  });
