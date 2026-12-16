/**
 * What the GitHub lambdas share: the kinds of todo (each one search of GitHub), the clients (REST reads, GraphQL for project boards), the
 * boards you named, the words in your language. Only github.move and github.comment write to GitHub — on your drag of a card, on your
 * click on a review's Post.
 */

export const API = "https://api.github.com";
export const STORE = "github-ext.seen";
export const BOARDS_STORE = "github-ext.boards";
/** The boards you picked on the GitHub page (beside the links in the settings). */
export const PICKED_STORE = "github-ext.picked";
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
    "Signed in as @{login}": "Angemeldet als @{login}",
    "No boards picked yet — pick them on the GitHub page.": "Noch keine Boards gewählt — wähle sie auf der GitHub-Seite.",
    "GitHub didn't answer ({status}).": "GitHub hat nicht geantwortet ({status}).",
    "Some boards couldn't be read: {error}": "Einige Boards ließen sich nicht lesen: {error}",
    "Review: {title}": "Prüfen: {title}",
    "Fix the failing checks: {title}": "Fehlgeschlagene Checks beheben: {title}",
    "Answer {who}: {title}": "{who} antworten: {title}",
    "GitHub: no token yet — set it in the GitHub plugin's settings.": "GitHub: noch kein Token – trag es in den Einstellungen des GitHub-Plugins ein.",
    "GitHub: sign in again — the token was refused (401: expired or revoked?).": "GitHub: bitte neu anmelden – das Token wurde abgelehnt (401: abgelaufen oder widerrufen?).",
    "{review} to review · {assigned} assigned · {checks} with failing checks · {mentioned} mentions to answer": "{review} zu prüfen · {assigned} zugewiesen · {checks} mit fehlgeschlagenen Checks · {mentioned} Erwähnungen zu beantworten",
    "GitHub didn't answer for {kinds} — those todos stay as they are.": "GitHub hat für {kinds} nicht geantwortet – diese Todos bleiben, wie sie sind.",
    "GitHub's rate limit is reached — next run.": "GitHubs Anfragelimit ist erreicht – beim nächsten Lauf weiter.",
    "{n} boards mirrored.": "{n} Boards gespiegelt.",
    "GitHub couldn't read {boards}: {error}": "GitHub konnte {boards} nicht lesen: {error}",
    "Moved to “{column}” on GitHub.": "Auf GitHub nach „{column}“ verschoben.",
    "The board on GitHub has no column “{column}”.": "Das Board auf GitHub hat keine Spalte „{column}“.",
    "GitHub refused the move: {error}": "GitHub hat das Verschieben abgelehnt: {error}",
    "That isn't a pull request's link on github.com (…/owner/repo/pull/<n>).": "Das ist kein Link auf einen Pull Request auf github.com (…/owner/repo/pull/<n>).",
    "GitHub has no pull request {ref} — or the token can't read it.": "GitHub hat keinen Pull Request {ref} – oder das Token darf ihn nicht lesen.",
    "GitHub refused the comment ({status}): {error}": "GitHub hat den Kommentar abgelehnt ({status}): {error}",
    "Posted in {ref}.": "In {ref} gepostet.",
    "{review} to review · {mine} yours · {team} of your team": "{review} zu prüfen · {mine} von dir · {team} aus deinem Team",
  },
  es: {
    "Signed in as @{login}": "Sesión iniciada como @{login}",
    "No boards picked yet — pick them on the GitHub page.": "Aún no hay tableros elegidos — elígelos en la página de GitHub.",
    "GitHub didn't answer ({status}).": "GitHub no respondió ({status}).",
    "Some boards couldn't be read: {error}": "Algunos tableros no se pudieron leer: {error}",
    "Review: {title}": "Revisar: {title}",
    "Fix the failing checks: {title}": "Corregir las comprobaciones fallidas: {title}",
    "Answer {who}: {title}": "Responder a {who}: {title}",
    "GitHub: no token yet — set it in the GitHub plugin's settings.": "GitHub: aún no hay token; añádelo en los ajustes del plugin de GitHub.",
    "GitHub: sign in again — the token was refused (401: expired or revoked?).": "GitHub: vuelve a iniciar sesión; el token fue rechazado (401: ¿caducado o revocado?).",
    "{review} to review · {assigned} assigned · {checks} with failing checks · {mentioned} mentions to answer": "{review} por revisar · {assigned} asignados · {checks} con comprobaciones fallidas · {mentioned} menciones por responder",
    "GitHub didn't answer for {kinds} — those todos stay as they are.": "GitHub no respondió para {kinds}; esas tareas se quedan como están.",
    "GitHub's rate limit is reached — next run.": "Se alcanzó el límite de peticiones de GitHub; en la próxima ejecución.",
    "{n} boards mirrored.": "{n} tableros reflejados.",
    "GitHub couldn't read {boards}: {error}": "GitHub no pudo leer {boards}: {error}",
    "Moved to “{column}” on GitHub.": "Movida a «{column}» en GitHub.",
    "The board on GitHub has no column “{column}”.": "El tablero en GitHub no tiene la columna «{column}».",
    "GitHub refused the move: {error}": "GitHub rechazó el movimiento: {error}",
    "That isn't a pull request's link on github.com (…/owner/repo/pull/<n>).": "Eso no es el enlace de un pull request en github.com (…/owner/repo/pull/<n>).",
    "GitHub has no pull request {ref} — or the token can't read it.": "GitHub no tiene el pull request {ref}, o el token no puede leerlo.",
    "GitHub refused the comment ({status}): {error}": "GitHub rechazó el comentario ({status}): {error}",
    "Posted in {ref}.": "Publicado en {ref}.",
    "{review} to review · {mine} yours · {team} of your team": "{review} por revisar · {mine} tuyos · {team} de tu equipo",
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
    return { status: r.status, ok: r.ok, body, scopes: r.headers.get("x-oauth-scopes") };
  };
  return { get };
}

/** GitHub's GraphQL (project boards live only there): a query, or — github.move only — a mutation. Its data; its first error thrown. */
/** A GraphQL answer as it is: { data, errors } — what could be read, and what couldn't (an organization that needs SSO …). */
export async function graphqlAll(token, query, variables = {}) {
  const r = await fetch(`${API}/graphql`, { method: "POST", headers: { ...headersOf(token), "content-type": "application/json" }, body: JSON.stringify({ query, variables }) });
  if (r.status === 401) throw new AuthError(`GitHub ${r.status}`);
  if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") throw new RateError(`GitHub ${r.status}`);
  const body = await r.json().catch(() => null);
  if (!r.ok || !body) throw new Error(`GitHub ${r.status}`);
  return { data: body.data ?? null, errors: body.errors ?? [] };
}

export async function graphql(token, query, variables = {}) {
  const r = await fetch(`${API}/graphql`, { method: "POST", headers: { ...headersOf(token), "content-type": "application/json" }, body: JSON.stringify({ query, variables }) });
  if (r.status === 401) throw new AuthError(`GitHub ${r.status}`);
  if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") throw new RateError(`GitHub ${r.status}`);
  const body = await r.json().catch(() => null);
  if (!r.ok || !body) throw new Error(`GitHub ${r.status}`);
  if (body.errors?.length) throw new Error(String(body.errors[0]?.message ?? "GraphQL error").slice(0, 300));
  return body.data;
}

/** A pull request's link on github.com → { repo: "owner/repo", number }, else null. */
export function prOfUrl(url) {
  let u;
  try {
    u = new URL(String(url ?? "").trim());
  } catch {
    return null;
  }
  if (!/^(www\.)?github\.com$/i.test(u.hostname) || !/^https?:$/.test(u.protocol)) return null;
  const m = /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/pull\/(\d{1,7})(?:\/|$)/.exec(u.pathname);
  return m ? { repo: `${m[1]}/${m[2]}`, number: Number(m[3]) } : null;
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
/** The boards picked on the GitHub page. */
export const pickedRows = (zeff) => allRows(zeff, PICKED_STORE);

/** A board by its part ("users/<login>/<n>" | "orgs/<login>/<n>"), or null. */
export function boardOfPart(part) {
  const m = /^(users|orgs)\/([A-Za-z0-9-]{1,39})\/(\d{1,6})$/.exec(String(part ?? ""));
  return m ? { part: m[0], owner: m[1] === "orgs" ? "organization" : "user", login: m[2], number: Number(m[3]) } : null;
}

/** The boards to mirror: the ones picked on the page and the ones linked in the settings, each once. */
export async function chosenBoards(zeff, linked) {
  const out = new Map(boardsOf(linked).map((b) => [b.part, b]));
  for (const r of await pickedRows(zeff)) {
    const b = boardOfPart(r.part);
    if (b && !out.has(b.part)) out.set(b.part, b);
  }
  return [...out.values()].slice(0, 20);
}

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
