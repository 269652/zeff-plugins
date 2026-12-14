/**
 * What the merge dialog shows and the merge flow makes: the tickets of the rows ticked (a Jira board's database — each row's key, title,
 * status) and the collective ticket — its title, description, project and type as you wrote them, else as proposed here: the words the
 * titles begin with, the list of the tickets, the project most of them are in. Each ticket's sub-task gets its title and a line saying
 * where it comes from. Read through Zeff (db.query); it changes nothing.
 * @param {{ db: number|string, rows: string, title?: string, body?: string, project?: string, type?: string }} event
 */
const KEY = /^[A-Z][A-Z0-9]+-\d+$/;
const WORDS = {
  de: {
    "Tick at least two tickets to merge them.": "Hak mindestens zwei Tickets an, um sie zusammenzufassen.",
    "None of the rows ticked has a Jira ticket key.": "Keine der angehakten Zeilen hat einen Jira-Ticketschlüssel.",
    "Collected from these tickets, to be done in one pass:": "Zusammengefasst aus diesen Tickets, in einem Durchgang zu erledigen:",
    "{n} tickets in one pass": "{n} Tickets in einem Durchgang",
    "From {key}: {title}": "Aus {key}: {title}",
  },
  es: {
    "Tick at least two tickets to merge them.": "Marca al menos dos tickets para unirlos.",
    "None of the rows ticked has a Jira ticket key.": "Ninguna de las filas marcadas tiene una clave de ticket de Jira.",
    "Collected from these tickets, to be done in one pass:": "Reunido de estos tickets, para hacerlo de una vez:",
    "{n} tickets in one pass": "{n} tickets de una vez",
    "From {key}: {title}": "De {key}: {title}",
  },
};

export async function handler(event, context) {
  const t = (s, vars = {}) => (WORDS[context.language]?.[s] ?? s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
  const ids = String(event.rows ?? "").split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);
  const db = Number(event.db);
  if (!Number.isInteger(db) || db <= 0 || ids.length < 2) return { ok: false, error: t("Tick at least two tickets to merge them.") };
  const rows = (await context.zeff.call("db.query", { database: db, ids, limit: 500 })).rows ?? [];
  const keyOf = (r) => {
    const named = Object.entries(r).find(([k, v]) => /^(key|schlüssel|clave|ticket)$/i.test(k) && KEY.test(String(v ?? "").trim().toUpperCase()));
    const any = named ?? Object.entries(r).find(([k, v]) => k !== "title" && KEY.test(String(v ?? "").trim().toUpperCase()));
    return any ? String(any[1]).trim().toUpperCase() : "";
  };
  const seen = new Set();
  const tickets = [];
  for (const r of rows) {
    const key = keyOf(r);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const title = String(r.title ?? "").trim() || key;
    const url = Object.values(r).find((v) => typeof v === "string" && /^https?:\/\/\S+\/browse\/[A-Z][A-Z0-9]+-\d+$/i.test(v)) ?? "";
    tickets.push({ key, title, status: String(r.Status ?? "").trim(), url, body: t("From {key}: {title}", { key, title }) + (url ? `\n${url}` : "") });
  }
  if (!tickets.length) return { ok: false, error: t("None of the rows ticked has a Jira ticket key.") };
  if (tickets.length < 2) return { ok: false, error: t("Tick at least two tickets to merge them.") };

  // The project most of them are in (the first one's on a tie); its first ticket's labels put the new one on the same board.
  const counts = new Map();
  for (const x of tickets) counts.set(x.key.split("-")[0], (counts.get(x.key.split("-")[0]) ?? 0) + 1);
  const projects = [...counts.keys()];
  const top = projects.reduce((a, b) => ((counts.get(b) ?? 0) > (counts.get(a) ?? 0) ? b : a), projects[0]);
  const project = String(event.project ?? "").trim().toUpperCase() || top;
  const like = tickets.find((x) => x.key.startsWith(`${project}-`))?.key ?? "";

  // The words all titles begin with ("Migration: …" ×4 → "Migration"), else the count.
  const words = tickets.map((x) => x.title.split(/\s+/));
  let n = 0;
  while (words.every((w) => w[n] !== undefined && w[n].toLowerCase() === words[0][n].toLowerCase())) n++;
  const common = words[0].slice(0, n).join(" ").replace(/[\s:–—-]+$/, "");
  const proposed = common.length >= 4 ? `${common} — ${t("{n} tickets in one pass", { n: tickets.length })}` : t("{n} tickets in one pass", { n: tickets.length });
  const own = String(event.body ?? "").trim();
  const list = [t("Collected from these tickets, to be done in one pass:"), "", ...tickets.map((x) => `- ${x.key}: ${x.title}`)].join("\n");

  return {
    ok: true,
    tickets,
    count: tickets.length,
    skipped: ids.length - tickets.length,
    projects,
    project,
    like,
    type: String(event.type ?? "").trim() || "Task",
    title: String(event.title ?? "").trim() || proposed,
    // (your own words, and the list of the tickets under them unless they name each)
    body: own ? (tickets.every((x) => own.includes(x.key)) ? own : `${own}\n\n${list}`) : list,
  };
}
