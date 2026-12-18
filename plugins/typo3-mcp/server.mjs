// An MCP server (stdio) for an agent working on a TYPO3 test system: the page tree, a page's content and the records' real
// fields read, pages and content made, changed, hidden or deleted. It doesn't click through the backend's forms: typo3-data.cjs drives
// the QA browser Zeff keeps signed in (ZEFF_BROWSER_CDP; the backend at ZEFF_CMS_URL) with Playwright and saves through TYPO3's own
// record saving (the DataHandler), as the signed-in editor and with their rights. No password passes through here.
// Plain Node, no packages of its own: playwright-core is Zeff's (ZEFF_NODE_MODULES).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const HELPER = path.join(path.dirname(fileURLToPath(import.meta.url)), "typo3-data.cjs");
const VERSION = "1.1.0";

const str = (d) => ({ type: "string", description: d });
const int = (d) => ({ type: "integer", description: d });
const strs = (d) => ({ type: "array", items: { type: "string" }, description: d });
const ints = (d) => ({ type: "array", items: { type: "integer" }, description: d });
const obj = (props, required = Object.keys(props)) => ({ type: "object", properties: props, required, additionalProperties: false });

/** The tools: each one call of the helper. */
const TOOLS = [
  {
    name: "typo3_status",
    description: "Ob das TYPO3-Backend des Testsystems erreichbar und der QA-Browser dort angemeldet ist. Zuerst aufrufen.",
    inputSchema: obj({}),
    args: () => ["children", "0"],
  },
  {
    name: "typo3_find_pages",
    description: "Seiten, deren Titel einen der Texte enthält: uid und Titel — mehrere Texte in einem Aufruf (texts), statt einen Aufruf je Text.",
    inputSchema: obj({ text: str("Teil des Seitentitels"), texts: strs("mehrere Titel-Teile auf einmal") }, []),
    args: (a) => ["pages", [...(a.texts ?? []), ...(a.text ? [a.text] : [])].map(String).join(" | ")],
  },
  {
    name: "typo3_page_info",
    description: "Seiten nach uid, viele auf einmal: ob es sie gibt (NOT THERE), Art (Seite, Ordner …), Titel und ihr Pfad im Seitenbaum. Für „gibt es die IDs aus der Konfiguration hier?“ — ein Aufruf statt typo3_record je uid.",
    inputSchema: obj({ uids: ints("uids der Seiten (bis 60)") }),
    args: (a) => ["page-info", (a.uids ?? []).map(String).join(",")],
  },
  {
    name: "typo3_tree",
    description: "Der Seitenbaum unter einer Seite auf einmal, eingerückt: uid, Art, Titel — Tiefe 1–4 (Standard 2). uid 0: von ganz oben. Statt typo3_children Ebene für Ebene.",
    inputSchema: obj({ uid: int("uid der Seite (0: oberste Ebene)"), depth: int("Tiefe 1–4") }, ["uid"]),
    args: (a) => ["tree", String(a.uid), String(a.depth ?? 2)],
  },
  {
    name: "typo3_children",
    description: "Die Unterseiten einer Seite: uid, Seite oder Ordner, Titel. uid 0: die oberste Ebene. Mehrere Ebenen: typo3_tree.",
    inputSchema: obj({ uid: int("uid der Seite") }),
    args: (a) => ["children", String(a.uid)],
  },
  {
    name: "typo3_content",
    description: "Die Inhaltselemente einer Seite (uid, Überschrift, verborgen) und ihre Adresse auf der Website — die Adresse nehmen, keine Pfade raten.",
    inputSchema: obj({ page: int("uid der Seite") }),
    args: (a) => ["content", String(a.page)],
  },
  {
    name: "typo3_record",
    description:
      "Nur lesen — speichert nichts, auch nicht mit new_on_page (das zeigt nur die Felder, die ein neues Element hätte). Die echten Feldnamen und Werte eines Datensatzes, seine Inline-Kinder und die Einstellungen eines Plugins (FlexForm: pi_flexform[data][<Blatt>][lDEF][<Einstellung>][vDEF]) — Feldnamen nie raten, hier nachsehen. Bei Auswahlfeldern stehen die Werte, die TYPO3 annimmt. Ohne uid, mit new_on_page (und ctype für tt_content): die Felder eines neuen Datensatzes dieses Typs. Tipp: Ein schon eingerichtetes Element desselben Plugins (z. B. auf der Hauptseite) zeigt dir, wie seine Einstellungen aussehen.",
    inputSchema: obj({ table: str("Tabelle: pages, tt_content, eine Kind-Tabelle …"), uid: int("uid des Datensatzes"), new_on_page: int("Seite eines neuen Datensatzes"), ctype: str("CType eines neuen Inhaltselements"), fields: strs("nur diese Felder (z. B. [\"title\", \"pi_flexform\"]) — statt aller") }, ["table"]),
    args: (a) => [...(a.uid ? ["record", String(a.table), String(a.uid)] : ["record", String(a.table), "new", String(a.new_on_page ?? 0), ...(a.ctype ? [String(a.ctype)] : [])]), ...(a.fields?.length ? ["--fields", a.fields.map(String).join(",")] : [])],
  },
  {
    name: "typo3_write",
    description:
      'Seiten und Datensätze anlegen oder ändern — wie TYPO3s DataHandler sie nimmt: {"data": {"pages": {"NEW1": {"pid": 12, "title": "…"}}, "tt_content": {"NEW2": {"pid": "NEW1", "CType": "…", "colPos": 0}}}}. Neue heißen NEW…, ein NEW-Schlüssel kann pid eines anderen sein; vorhandene mit ihrer uid. Alles in EINEM Aufruf. Die Antwort nennt die uids der neuen Seiten (die neueste mit dem Titel; ältere gleichnamige stehen getrennt dabei). Plugin-Einstellungen verschachtelt wie typo3_record ihren Pfad zeigt: {"pi_flexform": {"data": {"sDEF": {"lDEF": {"search.targetPage": {"vDEF": "123"}}}}}}; ein neues Element eines Abschnitts (Filter …) unter einem eigenen Schlüssel: {"search.query.filter": {"el": {"f1": {"field": {"el": {"field": {"vDEF": "…"}, "value": {"vDEF": "…"}}}}}}}. Verweisen Einstellungen auf neue Seiten (Ziel-Seite, Rücksprung), leg zuerst die Seiten an und dann die Inhalte mit deren uids — in Plugin-Einstellungen werden NEW-Schlüssel nicht ersetzt. Nach dem Speichern liest das Werkzeug die Plugin-Einstellungen zurück: „⚠ … NOT kept“ heißt, TYPO3 hat den Wert verworfen (meist ein Auswahlfeld, das ihn nicht anbietet) — nenn das im Bericht, rate keinen Ersatzwert.',
    inputSchema: obj({ data: { type: "object", description: "data: Tabelle → Schlüssel (NEW… oder uid) → Felder" }, cmd: { type: "object", description: "cmd des DataHandlers (optional)" } }, ["data"]),
    file: (a) => ({ data: a.data, ...(a.cmd ? { cmd: a.cmd } : {}) }),
    args: (_a, file) => ["write", file],
  },
  {
    name: "typo3_set_pages_hidden",
    description: "Seiten sichtbar oder verborgen setzen — mehrere auf einmal, in einem Speichern (hidden=false: sichtbar; hidden=true: verborgen). Das schnelle Mittel statt Klicks im Backend; danach mit typo3_page_info / typo3_record (fields: [\"hidden\"]) prüfen.",
    inputSchema: obj({ uids: { type: "array", items: { type: "integer" }, description: "uids der Seiten" }, hidden: { type: "boolean", description: "true: verbergen, false: sichtbar machen" } }, ["uids", "hidden"]),
    args: (a) => ["set-hidden", a.hidden ? "1" : "0", (a.uids || []).map(Number).join(",")],
  },
  {
    name: "typo3_hide_page",
    description: "Eine Seite verbergen (nicht löschen).",
    inputSchema: obj({ uid: int("uid der Seite") }),
    args: (a) => ["hide-page", String(a.uid)],
  },
  {
    name: "typo3_delete",
    description: "Einen Datensatz löschen — nur einen, den du selbst angelegt hast.",
    inputSchema: obj({ table: str("Tabelle"), uid: int("uid") }),
    args: (a) => ["delete", String(a.table), String(a.uid)],
  },
  {
    name: "typo3_clear_cache",
    description: "Den Cache einer Seite leeren (nach dem Anlegen, bevor du sie auf der Website ansiehst).",
    inputSchema: obj({ page: int("uid der Seite") }),
    args: (a) => ["clear-cache", String(a.page)],
  },
];

/** What is missing to work at all (no QA browser, no backend) — null: nothing. */
function missing() {
  if (!process.env.ZEFF_BROWSER_CDP) return "Kein QA-Browser (ZEFF_BROWSER_CDP fehlt): Diese Werkzeuge gehen nur in einem Schritt auf dem Testsystem, dessen Umgebung ein TYPO3-Backend mit Anmeldung hat.";
  if (!process.env.ZEFF_CMS_URL) return "Kein Backend (ZEFF_CMS_URL fehlt): In der Umgebung des Testsystems ist keine Anmeldung fürs CMS hinterlegt.";
  return null;
}

/**
 * The helper, kept: one process in "serve" — connected to the QA browser and the backend loaded once, for every call after it (a process
 * of its own per call loaded the whole backend each time: a run of lookups took minutes and timed out). Gone or stuck: started anew.
 */
let helper = null;
let nextId = 1;
function helperProcess() {
  if (helper && helper.child.exitCode === null && !helper.child.killed) return helper;
  const nodePath = [process.env.ZEFF_NODE_MODULES, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  const child = spawn(process.execPath, [HELPER, "serve"], { env: { ...process.env, NODE_PATH: nodePath }, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  const h = { child, waiting: new Map(), err: "" };
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    const w = h.waiting.get(m.id);
    if (w) {
      h.waiting.delete(m.id);
      w(m);
    }
  });
  child.stderr.on("data", (d) => {
    h.err = (h.err + String(d)).slice(-4000);
  });
  child.on("exit", (code) => {
    for (const w of h.waiting.values()) w({ code: code || 1, text: h.err.trim() || `The helper ended (${code}).` });
    h.waiting.clear();
    if (helper === h) helper = null;
  });
  helper = h;
  return h;
}

/** One call of the helper → { text, isError }. */
function run(tool, input) {
  const why = missing();
  if (why) return Promise.resolve({ text: why, isError: true });
  let file = null;
  if (tool.file) {
    file = path.join(os.tmpdir(), `typo3-mcp-${process.pid}-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(tool.file(input)), { encoding: "utf8", mode: 0o600 });
  }
  const [cmd, ...args] = tool.args(input, file);
  const h = helperProcess();
  const id = nextId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      // (stuck: this call answered, the helper started anew for the next)
      h.waiting.delete(id);
      h.child.kill();
      done({ code: 1, text: "Keine Antwort nach 180 s — das Backend hängt oder lädt nicht. Der nächste Aufruf beginnt eine neue Sitzung." });
    }, 180_000);
    const done = (m) => {
      clearTimeout(timer);
      if (file) fs.rm(file, { force: true }, () => {});
      const code = Number(m.code) || 0;
      let text = String(m.text ?? "").trim() || (code ? "failed" : "Done.");
      if (code === 3) text += `\n\nNicht angemeldet: Melde „Zugang falsch: backend ${process.env.ZEFF_CMS_URL}“ — der Nutzer meldet den QA-Browser neu an.`;
      if (/Cannot find module 'playwright-core'/.test(text)) text += "\n\n(Zeffs playwright-core nicht gefunden: ZEFF_NODE_MODULES fehlt — das Plugin braucht ein neueres Zeff.)";
      resolve({ text, isError: code !== 0 });
    };
    h.waiting.set(id, done);
    h.child.stdin.write(`${JSON.stringify({ id, cmd, args })}\n`);
  });
}

const send = (msg) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...msg })}\n`);

async function handle(m) {
  if (m.id === undefined || m.id === null) return; // (a notification)
  switch (m.method) {
    case "initialize":
      return send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "typo3", version: VERSION } } });
    case "ping":
      return send({ id: m.id, result: {} });
    case "tools/list":
      return send({ id: m.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === m.params?.name);
      if (!tool) return send({ id: m.id, error: { code: -32602, message: `Unknown tool: ${m.params?.name}` } });
      const r = await run(tool, m.params?.arguments ?? {});
      return send({ id: m.id, result: { content: [{ type: "text", text: r.text }], isError: r.isError } });
    }
    default:
      return send({ id: m.id, error: { code: -32601, message: `Method not found: ${m.method}` } });
  }
}

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let m;
  try {
    m = JSON.parse(line);
  } catch {
    return send({ id: null, error: { code: -32700, message: "Parse error" } });
  }
  handle(m).catch((e) => send({ id: m.id ?? null, error: { code: -32603, message: e instanceof Error ? e.message : String(e) } }));
});
