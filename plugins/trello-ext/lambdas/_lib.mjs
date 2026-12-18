/**
 * What the Trello connector's lambdas share: the REST client (the key and token in the Authorization header, never in an address), the
 * boards named in the settings, the plugin's store and its texts in German and Spanish.
 */

export const API = "https://api.trello.com/1";
export const BOARDS_STORE = "trello-ext.boards";
/** At most this many boards, and cards per board. */
export const MAX_BOARDS = 20;
export const MAX_CARDS = 1000;

const STRINGS = {
  de: {
    "Trello: no key or token yet — set them in the Trello plugin's settings.": "Trello: noch kein Schlüssel oder Token — trag sie in den Einstellungen des Trello-Plugins ein.",
    "No boards named — add their links in the Trello plugin's settings.": "Keine Boards genannt — trag ihre Links in den Einstellungen des Trello-Plugins ein.",
    "Trello: the token was refused (401: expired or revoked?) — make a new one.": "Trello: Das Token wurde abgelehnt (401: abgelaufen oder widerrufen?) — erstelle ein neues.",
    "Trello's rate limit is reached — next run.": "Das Anfragelimit von Trello ist erreicht — beim nächsten Lauf.",
    "{n} boards mirrored.": "{n} Boards gespiegelt.",
    "Trello couldn't read {boards}: {error}": "Trello konnte {boards} nicht lesen: {error}",
    "Moved to “{column}” on Trello.": "Auf Trello nach „{column}“ verschoben.",
    "The board on Trello has no list “{column}”.": "Das Board auf Trello hat keine Liste „{column}“.",
    "That card isn't on this board any more.": "Diese Karte ist nicht mehr auf diesem Board.",
    "Trello refused the move: {error}": "Trello hat das Verschieben abgelehnt: {error}",
    "Trello refused the move — the token may only read, or it was revoked. Make one that may read and write.": "Trello hat das Verschieben abgelehnt — das Token darf nur lesen oder wurde widerrufen. Erstelle eines, das lesen und schreiben darf.",
  },
  es: {
    "Trello: no key or token yet — set them in the Trello plugin's settings.": "Trello: aún no hay clave ni token — ponlos en los ajustes del plugin de Trello.",
    "No boards named — add their links in the Trello plugin's settings.": "No hay tableros — añade sus enlaces en los ajustes del plugin de Trello.",
    "Trello: the token was refused (401: expired or revoked?) — make a new one.": "Trello: el token fue rechazado (401: ¿caducado o revocado?) — crea uno nuevo.",
    "Trello's rate limit is reached — next run.": "Se alcanzó el límite de peticiones de Trello — en la próxima ejecución.",
    "{n} boards mirrored.": "{n} tableros reflejados.",
    "Trello couldn't read {boards}: {error}": "Trello no pudo leer {boards}: {error}",
    "Moved to “{column}” on Trello.": "Movida a «{column}» en Trello.",
    "The board on Trello has no list “{column}”.": "El tablero en Trello no tiene la lista «{column}».",
    "That card isn't on this board any more.": "Esa tarjeta ya no está en este tablero.",
    "Trello refused the move: {error}": "Trello rechazó el movimiento: {error}",
    "Trello refused the move — the token may only read, or it was revoked. Make one that may read and write.": "Trello rechazó el movimiento — el token solo puede leer o fue revocado. Crea uno que pueda leer y escribir.",
  },
};

/** A text in the person's language (German, Spanish, else English), {placeholders} filled — said by the building block kit.text.say of kit-core, from this plugin's own table. */
export const sayFor = (zeff, lang) => async (key, vars = {}) => (await zeff.call("lambda.invoke", { name: "kit.text.say", event: { strings: STRINGS, lang, key, vars } })).text;

/** Trello turned the key or token away (401). */
export class AuthError extends Error {}
/** Trello's rate limit (429) — stop, try next run. */
export class RateError extends Error {}

const SAFE = /^[A-Za-z0-9_-]{8,200}$/;
/** The key and token from the settings — empty when not set, or not what Trello gives (they go into a header). */
export function credentialsOf(secrets) {
  const key = String(secrets?.TRELLO_KEY ?? "").trim();
  const token = String(secrets?.TRELLO_TOKEN ?? "").trim();
  return SAFE.test(key) && SAFE.test(token) ? { key, token } : null;
}

/** The REST client: GET, and PUT for the one write (a card moved). */
export function trello({ key, token }, zeff) {
  const call = async (method, path, body) => {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `OAuth oauth_consumer_key="${key}", oauth_token="${token}"`,
        accept: "application/json",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (r.ok) return r.status === 204 ? null : r.json();
    // What a refused answer means is the building block kit.http.classify's (kit-core): sign in again, a rate limit, or an error.
    const what = await zeff.call("lambda.invoke", { name: "kit.http.classify", event: { status: r.status, headers: { "retry-after": r.headers.get("retry-after") ?? undefined } } });
    if (what.kind === "auth") throw new AuthError(`Trello 401: ${(await r.text().catch(() => "")).slice(0, 120)}`);
    if (what.kind === "rate") throw new RateError(`Trello ${r.status}`);
    throw new Error(`Trello ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
  };
  return { get: (path) => call("GET", path), put: (path, body) => call("PUT", path, body) };
}

/** The boards you named (their links: https://trello.com/b/<shortLink>/<name>): each { part: its short link }. What isn't such a link is left out. */
export function boardsOf(text) {
  const out = new Set();
  for (const m of String(text ?? "").matchAll(/trello\.com\/b\/([A-Za-z0-9]{8})(?![A-Za-z0-9])/g)) out.add(m[1]);
  return [...out].slice(0, MAX_BOARDS).map((part) => ({ part }));
}

/** A board's open lists, in Trello's order. */
export async function listsOf(api, boardId) {
  const lists = await api.get(`/boards/${boardId}/lists?filter=open&fields=name,pos`);
  return (Array.isArray(lists) ? lists : []).slice().sort((a, b) => Number(a.pos) - Number(b.pos));
}

/** The boards mirrored, as the last sync noted them. */
export async function boardRows(zeff) {
  const out = [];
  for (let offset = 0; ; offset += 500) {
    const { rows: page, total } = await zeff.call("store.query", { store: BOARDS_STORE, limit: 500, offset });
    out.push(...page);
    if (!page.length || out.length >= total) return out;
  }
}
