/**
 * What the GitHub lambdas share: the kinds of todo (each one search of GitHub), the clients (REST reads, GraphQL for project boards), the
 * boards you named, the words in your language. Only github.move writes to GitHub — on your drag of a card.
 */

export const API = "https://api.github.com";
export const STORE = "github-ext.seen";
export const BOARDS_STORE = "github-ext.boards";
/** At most this many results per kind (3 pages of 50): more and that kind is not settled this run (what is missing can't be told). */
export const MAX_PER_KIND = 150;
/** At most this many todos that left a list are looked up per run (the rest next run). */
export const MAX_GONE = 30;
/** Mentions: at most this many conversations read per run, and only mentions this recent make a todo. */
export const MAX_MENTIONS = 30;
export const MENTION_DAYS = 30;

/** The kinds: the search, the todo's words, its source line, its state on its card. */
export const KINDS = {
  review: { q: "is:open is:pr review-requested:@me archived:false", text: "Review: {title}", source: "GitHub · review requested", state: "review requested" },
  assigned: { q: "is:open assignee:@me archived:false", text: "{title}", source: "GitHub · assigned", state: "open" },
  checks: { q: "is:open is:pr author:@me status:failure archived:false", text: "Fix the failing checks: {title}", source: "GitHub · checks failing", state: "checks failing" },
  mentioned: { q: "is:open mentions:@me archived:false", text: "Answer {who}: {title}", source: "GitHub · mentioned", state: "mentioned", pages: 1 },
};

const STRINGS = {
  de: {
    "Review: {title}": "Prüfen: {title}",
    "Fix the failing checks: {title}": "Fehlgeschlagene Checks beheben: {title}",
    "Answer {who}: {title}": "{who} antworten: {title}",
    "GitHub: no token yet — set it in the GitHub plugin's settings.": "GitHub: noch kein Token – trag es in den Einstellungen des GitHub-Plugins ein.",
    "GitHub: sign in again — the token was refused (401: expired or revoked?).": "GitHub: bitte neu anmelden – das Token wurde abgelehnt (401: abgelaufen oder widerrufen?).",
    "{review} to review · {assigned} assigned · {checks} with failing checks · {mentioned} mentions to answer": "{review} zu prüfen · {assigned} zugewiesen · {checks} mit fehlgeschlagenen Checks · {mentioned} Erwähnungen zu beantworten",
    "GitHub didn't answer for {kinds} — those todos stay as they are.": "GitHub hat für {kinds} nicht geantwortet – diese Todos bleiben, wie sie sind.",
    "GitHub's rate limit is reached — next run.": "GitHubs Anfragelimit ist erreicht – beim nächsten Lauf weiter.",
    "No boards named — add their links in the GitHub plugin's settings.": "Keine Boards angegeben – trag ihre Links in den Einstellungen des GitHub-Plugins ein.",
    "{n} boards mirrored.": "{n} Boards gespiegelt.",
    "GitHub couldn't read {boards}: {error}": "GitHub konnte {boards} nicht lesen: {error}",
    "Moved to “{column}” on GitHub.": "Auf GitHub nach „{column}“ verschoben.",
    "The board on GitHub has no column “{column}”.": "Das Board auf GitHub hat keine Spalte „{column}“.",
    "GitHub refused the move: {error}": "GitHub hat das Verschieben abgelehnt: {error}",
  },
  es: {
    "Review: {title}": "Revisar: {title}",
    "Fix the failing checks: {title}": "Corregir las comprobaciones fallidas: {title}",
    "Answer {who}: {title}": "Responder a {who}: {title}",
    "GitHub: no token yet — set it in the GitHub plugin's settings.": "GitHub: aún no hay token; añádelo en los ajustes del plugin de GitHub.",
    "GitHub: sign in again — the token was refused (401: expired or revoked?).": "GitHub: vuelve a iniciar sesión; el token fue rechazado (401: ¿caducado o revocado?).",
    "{review} to review · {assigned} assigned · {checks} with failing checks · {mentioned} mentions to answer": "{review} por revisar · {assigned} asignados · {checks} con comprobaciones fallidas · {mentioned} menciones por responder",
    "GitHub didn't answer for {kinds} — those todos stay as they are.": "GitHub no respondió para {kinds}; esas tareas se quedan como están.",
    "GitHub's rate limit is reached — next run.": "Se alcanzó el límite de peticiones de GitHub; en la próxima ejecución.",
    "No boards named — add their links in the GitHub plugin's settings.": "No hay tableros; añade sus enlaces en los ajustes del plugin de GitHub.",
    "{n} boards mirrored.": "{n} tableros reflejados.",
    "GitHub couldn't read {boards}: {error}": "GitHub no pudo leer {boards}: {error}",
    "Moved to “{column}” on GitHub.": "Movida a «{column}» en GitHub.",
    "The board on GitHub has no column “{column}”.": "El tablero en GitHub no tiene la columna «{column}».",
    "GitHub refused the move: {error}": "GitHub rechazó el movimiento: {error}",
  },
};
export const tFor = (lang) => (key, vars = {}) => (STRINGS[String(lang ?? "").slice(0, 2)]?.[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));

/** A refused token (401) — the flow asks you to sign in again. */
export class AuthError extends Error {}
/** GitHub's rate limit (403/429 with none left) — stop, try next run. */
export class RateError extends Error {}

const headersOf = (token) => ({ authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "Zeff" });

/** The REST client: GET only. */
export function github(token) {
  const get = async (path) => {
    const r = await fetch(path.startsWith("http") ? path : `${API}${path}`, { headers: headersOf(token) });
    if (r.status === 401) throw new AuthError(`GitHub ${r.status}`);
    if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") throw new RateError(`GitHub ${r.status}`);
    const body = r.status === 204 ? null : await r.json().catch(() => null);
    return { status: r.status, ok: r.ok, body };
  };
  return { get };
}

/** GitHub's GraphQL (project boards live only there): a query, or — github.move only — a mutation. Its data; its first error thrown. */
export async function graphql(token, query, variables = {}) {
  const r = await fetch(`${API}/graphql`, { method: "POST", headers: { ...headersOf(token), "content-type": "application/json" }, body: JSON.stringify({ query, variables }) });
  if (r.status === 401) throw new AuthError(`GitHub ${r.status}`);
  if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") throw new RateError(`GitHub ${r.status}`);
  const body = await r.json().catch(() => null);
  if (!r.ok || !body) throw new Error(`GitHub ${r.status}`);
  if (body.errors?.length) throw new Error(String(body.errors[0]?.message ?? "GraphQL error").slice(0, 300));
  return body.data;
}

/** "owner/repo#12" of an issue or pull request as the search gives it. */
export const keyOf = (it) => {
  const m = /\/repos\/([^/]+\/[^/]+)$/.exec(String(it.repository_url ?? ""));
  return m ? `${m[1]}#${it.number}` : null;
};

/** What the todo's card shows of it: its first lines, without a template's hidden comments. */
export const excerptOf = (body) =>
  String(body ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 600);

async function allRows(zeff, store) {
  const out = [];
  for (let offset = 0; ; offset += 500) {
    const { rows: page, total } = await zeff.call("store.query", { store, limit: 500, offset });
    out.push(...page);
    if (!page.length || out.length >= total) return out;
  }
}
/** All rows of the plugin's store of what it saw open. */
export const seenRows = (zeff) => allRows(zeff, STORE);
/** The boards mirrored, as the last sync noted them. */
export const boardRows = (zeff) => allRows(zeff, BOARDS_STORE);

/**
 * The boards you named (their links: https://github.com/users/<you>/projects/3, …/orgs/<org>/projects/1): each { part "users/<you>/3",
 * owner "user" | "organization", login, number }. What isn't such a link is left out.
 */
export function boardsOf(text) {
  const out = new Map();
  for (const m of String(text ?? "").matchAll(/github\.com\/(users|orgs)\/([A-Za-z0-9-]{1,39})\/projects\/(\d{1,6})/g)) {
    const part = `${m[1]}/${m[2]}/${m[3]}`;
    out.set(part, { part, owner: m[1] === "orgs" ? "organization" : "user", login: m[2], number: Number(m[3]) });
  }
  return [...out.values()].slice(0, 20);
}

/** A board's Status field (its columns in GitHub's order) and, page by page, its cards — the query. */
export const boardQuery = (owner) => `query($login: String!, $number: Int!, $after: String) {
  ${owner}(login: $login) {
    projectV2(number: $number) {
      id title url
      field(name: "Status") { ... on ProjectV2SingleSelectField { id name options { id name } } }
      items(first: 100, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id type updatedAt createdAt
          content {
            __typename
            ... on Issue { title url number state repository { nameWithOwner } author { login } assignees(first: 10) { nodes { login } } }
            ... on PullRequest { title url number state repository { nameWithOwner } author { login } assignees(first: 10) { nodes { login } } }
            ... on DraftIssue { title }
          }
          fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { optionId name } }
        }
      }
    }
  }
}`;
