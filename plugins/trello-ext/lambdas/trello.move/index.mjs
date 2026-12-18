import { AuthError, credentialsOf, listsOf, sayFor, trello } from "./lib.mjs";

/**
 * A card moved to another list on its Trello board — the one write of this plugin, done because you dropped the card into that column on
 * the board Zeff mirrors (the flow trello.move-card). part: the board's short link; key: the card's id; column: the list's name (the
 * first open list of that name). Only a card of that board is moved. Moving needs a token that may write.
 */
export async function handler(event, context) {
  const t = sayFor(context.zeff, context.language);
  const creds = credentialsOf(context.secrets);
  const part = String(event?.part ?? "");
  const key = String(event?.key ?? "");
  const column = String(event?.column ?? "");
  if (!creds) throw new Error(await t("Trello: no key or token yet — set them in the Trello plugin's settings."));
  if (!/^[A-Za-z0-9]{8}$/.test(part) || !/^[a-f0-9]{24}$/.test(key) || !column) throw new Error("part, key and column are needed.");
  const api = trello(creds, context.zeff);
  try {
    const board = await api.get(`/boards/${part}?fields=name`);
    const list = (await listsOf(api, board.id)).find((l) => l.name === column);
    if (!list) throw new Error(await t("The board on Trello has no list “{column}”.", { column }));
    const card = await api.get(`/cards/${key}?fields=idBoard,idList`);
    if (card?.idBoard !== board.id) throw new Error(await t("That card isn't on this board any more."));
    if (card.idList !== list.id) await api.put(`/cards/${key}`, { idList: list.id });
    return { ok: true, message: await t("Moved to “{column}” on Trello.", { column }) };
  } catch (e) {
    if (e instanceof AuthError) throw new Error(await t("Trello refused the move — the token may only read, or it was revoked. Make one that may read and write."));
    throw new Error(await t("Trello refused the move: {error}", { error: e instanceof Error ? e.message : String(e) }));
  }
}
