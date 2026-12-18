import { AuthError, MAX_CARDS, RateError, boardsOf, credentialsOf, listsOf, sayFor, trello } from "./lib.mjs";

/** A mirror's setup for a board: its lists as a board view, the card's other fields, its cards moved by the flow trello.move-card. */
const setupOf = (title) => ({
  title,
  titleName: "Card",
  properties: [
    { id: "list", name: "List", type: "select" },
    { id: "labels", name: "Labels", type: "multi_select" },
    { id: "members", name: "Members", type: "text" },
    { id: "due", name: "Due", type: "date" },
    { id: "done", name: "Due done", type: "checkbox" },
    { id: "url", name: "Link", type: "url" },
    { id: "key", name: "Key", type: "text" },
  ],
  views: [
    { name: "Board", type: "board", groupBy: "list", hidden: ["key"] },
    { name: "Table", type: "table", hidden: ["key"] },
  ],
  fullWidth: true,
  locked: true,
  source: "trello",
  move: { flow: "trello.move-card", prop: "list" },
});

/** When a card was made: Trello's ids start with the second it was made in. */
const madeAt = (id) => {
  const s = parseInt(String(id).slice(0, 8), 16);
  return Number.isFinite(s) && s > 0 ? new Date(s * 1000).toISOString() : null;
};

/**
 * The Trello boards you named (TRELLO_BOARDS: their links), each as a mirror of a Workspace board for the flow trello.sync-boards: its
 * open lists in Trello's order as the columns, each open card of an open list with its list, labels, members, due date, link and
 * description. A board that can't be read is said, the others go on. Reads only.
 */
export async function handler(_event, context) {
  const t = sayFor(context.zeff, context.language);
  const at = new Date().toISOString();
  const creds = credentialsOf(context.secrets);
  if (!creds) return { ok: false, authFailed: false, message: await t("Trello: no key or token yet — set them in the Trello plugin's settings."), at, boards: [] };
  const named = boardsOf(context.secrets.TRELLO_BOARDS);
  if (!named.length) return { ok: true, authFailed: false, message: await t("No boards named — add their links in the Trello plugin's settings."), at, boards: [] };
  const api = trello(creds, context.zeff);
  const boards = [];
  const failed = [];
  try {
    for (const b of named) {
      try {
        // The link's short id gives the board; its own id reads the rest.
        const board = await api.get(`/boards/${b.part}?fields=name,url,shortLink,closed`);
        const lists = await listsOf(api, board.id);
        const listName = new Map(lists.map((l) => [l.id, String(l.name ?? "").slice(0, 80)]));
        const members = await api.get(`/boards/${board.id}/members?fields=username,fullName`);
        const who = new Map((Array.isArray(members) ? members : []).map((m) => [m.id, m.fullName || m.username]));
        const cards = await api.get(`/boards/${board.id}/cards?filter=open&fields=name,idList,shortUrl,url,due,dueComplete,labels,idMembers,dateLastActivity,desc,pos`);
        const records = (Array.isArray(cards) ? cards : [])
          // A card of an archived list is open to Trello, but you don't see it on the board.
          .filter((c) => listName.has(c.idList))
          .sort((x, y) => Number(x.pos) - Number(y.pos))
          .slice(0, MAX_CARDS)
          .map((c) => ({
            key: c.id,
            title: String(c.name ?? "").slice(0, 300),
            cells: {
              list: listName.get(c.idList),
              labels: [...new Set((c.labels ?? []).map((l) => String(l.name || l.color || "").slice(0, 80)).filter(Boolean))],
              members: (c.idMembers ?? []).map((id) => who.get(id)).filter(Boolean).join(", "),
              due: c.due ? String(c.due).slice(0, 10) : "",
              done: !!c.dueComplete,
              url: c.shortUrl || c.url || board.url,
            },
            markdown: String(c.desc ?? "").slice(0, 20000),
            createdAt: madeAt(c.id),
            updatedAt: c.dateLastActivity ?? null,
          }));
        boards.push({ part: b.part, title: board.name, url: board.url, setup: setupOf(board.name), records, columns: lists.map((l) => listName.get(l.id)) });
      } catch (e) {
        if (e instanceof AuthError || e instanceof RateError) throw e;
        failed.push({ part: b.part, error: e instanceof Error ? e.message : String(e) });
      }
    }
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, authFailed: true, message: await t("Trello: the token was refused (401: expired or revoked?) — make a new one."), at, boards: [] };
    if (e instanceof RateError) return { ok: false, authFailed: false, message: await t("Trello's rate limit is reached — next run."), at, boards };
    throw e;
  }
  const message = [await t("{n} boards mirrored.", { n: boards.length }), failed.length ? await t("Trello couldn't read {boards}: {error}", { boards: failed.map((f) => f.part).join(", "), error: failed[0].error }) : ""].filter(Boolean).join(" ");
  return { ok: !failed.length, authFailed: false, message, at, boards };
}
