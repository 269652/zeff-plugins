// An MCP server (stdio) for an agent working on a TYPO3 test system: the page tree, a page's content and the records' real
// fields read, pages and content made, changed, hidden or deleted. It doesn't click through the backend's forms: typo3-data.cjs drives
// the QA browser Zeff keeps signed in (ZEFF_BROWSER_CDP; the backend at ZEFF_CMS_URL) with Playwright and saves through TYPO3's own
// record saving (the DataHandler), as the signed-in editor and with their rights. No password passes through here.
// Plain Node, no packages of its own: playwright-core is Zeff's (ZEFF_NODE_MODULES).
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const HELPER = path.join(path.dirname(fileURLToPath(import.meta.url)), "typo3-data.cjs");
const VERSION = "1.0.0";

const str = (d) => ({ type: "string", description: d });
const int = (d) => ({ type: "integer", description: d });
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
    description: "Seiten, deren Titel den Text enthält: uid und Titel.",
    inputSchema: obj({ text: str("Teil des Seitentitels") }),
    args: (a) => ["pages", String(a.text)],
  },
  {
    name: "typo3_children",
    description: "Die Unterseiten einer Seite: uid, Seite oder Ordner, Titel. uid 0: die oberste Ebene.",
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
      "Die echten Feldnamen und Werte eines Datensatzes, seine Inline-Kinder und die Einstellungen eines Plugins (FlexForm: pi_flexform[data][<Blatt>][lDEF][<Einstellung>][vDEF]) — Feldnamen nie raten, hier nachsehen. Bei Auswahlfeldern stehen die Werte, die TYPO3 annimmt. Ohne uid, mit new_on_page (und ctype für tt_content): die Felder eines neuen Datensatzes dieses Typs. Tipp: Ein schon eingerichtetes Element desselben Plugins (z. B. auf der Hauptseite) zeigt dir, wie seine Einstellungen aussehen.",
    inputSchema: obj({ table: str("Tabelle: pages, tt_content, eine Kind-Tabelle …"), uid: int("uid des Datensatzes"), new_on_page: int("Seite eines neuen Datensatzes"), ctype: str("CType eines neuen Inhaltselements") }, ["table"]),
    args: (a) => (a.uid ? ["record", String(a.table), String(a.uid)] : ["record", String(a.table), "new", String(a.new_on_page ?? 0), ...(a.ctype ? [String(a.ctype)] : [])]),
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

/** One call of the helper → { text, isError }. */
function run(tool, input) {
  const why = missing();
  if (why) return Promise.resolve({ text: why, isError: true });
  let file = null;
  if (tool.file) {
    file = path.join(os.tmpdir(), `typo3-mcp-${process.pid}-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(tool.file(input)), { encoding: "utf8", mode: 0o600 });
  }
  const nodePath = [process.env.ZEFF_NODE_MODULES, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  return new Promise((resolve) => {
    execFile(process.execPath, [HELPER, ...tool.args(input, file)], { env: { ...process.env, NODE_PATH: nodePath }, timeout: 180_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (file) fs.rm(file, { force: true }, () => {});
      const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
      let text = `${stdout ?? ""}${stderr ? `\n${stderr}` : ""}`.trim() || (code ? String(err?.message ?? "failed") : "Done.");
      if (code === 3) text += `\n\nNicht angemeldet: Melde „Zugang falsch: backend ${process.env.ZEFF_CMS_URL}“ — der Nutzer meldet den QA-Browser neu an.`;
      if (/Cannot find module 'playwright-core'/.test(text)) text += "\n\n(Zeffs playwright-core nicht gefunden: ZEFF_NODE_MODULES fehlt — das Plugin braucht ein neueres Zeff.)";
      resolve({ text, isError: code !== 0 });
    });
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
