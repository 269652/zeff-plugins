import { seenRows } from "./lib.mjs";

/** Whether a token is set, and what the last sync saw open, per kind — for the GitHub page. Asks GitHub nothing. */
export async function handler(_event, context) {
  const counts = { review: 0, assigned: 0, checks: 0 };
  for (const r of await seenRows(context.zeff)) if (r.kind in counts) counts[r.kind]++;
  return { tokenSet: !!String(context.secrets.GITHUB_TOKEN ?? "").trim(), ...counts };
}
