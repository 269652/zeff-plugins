import { boardRows, credentialsOf } from "./lib.mjs";

/** Whether a key and token are set and boards named, and the boards mirrored — for the Trello page. Asks Trello nothing. */
export async function handler(_event, context) {
  const boards = (await boardRows(context.zeff)).map((b) => ({ part: b.part, title: b.title, url: b.url, database: b.database, syncedAt: b.synced_at })).sort((a, b) => String(a.title).localeCompare(String(b.title)));
  return { credentialsSet: !!credentialsOf(context.secrets), boardsSet: !!String(context.secrets.TRELLO_BOARDS ?? "").trim(), boards };
}
