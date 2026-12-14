import { boardRows, seenRows } from "./lib.mjs";

/** Whether a token is set, what the last sync saw open per kind, and the boards mirrored — for the GitHub page. Asks GitHub nothing. */
export async function handler(_event, context) {
  const counts = { review: 0, assigned: 0, checks: 0, mentioned: 0 };
  for (const r of await seenRows(context.zeff)) if (r.kind in counts) counts[r.kind]++;
  const boards = (await boardRows(context.zeff)).map((b) => ({ part: b.part, title: b.title, url: b.url, database: b.database, syncedAt: b.synced_at })).sort((a, b) => String(a.title).localeCompare(String(b.title)));
  return { tokenSet: !!String(context.secrets.GITHUB_TOKEN ?? "").trim(), boardsSet: !!String(context.secrets.GITHUB_BOARDS ?? "").trim(), ...counts, boards };
}
