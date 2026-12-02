/** The new suggestions as the review queue shows them (what waits for your word): the newest first, ten at most. */
const SUGGESTIONS = "@introspection-ext.i2";

export async function handler(event, context) {
  let rows = [];
  try {
    rows = (await context.zeff.call("db.query", { database: SUGGESTIONS, where: { Status: "New" }, sort: "-Found", limit: 10 })).rows ?? [];
  } catch {
    return []; // (the package isn't installed yet)
  }
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title ?? ""),
    detail: [r.What, r.Why].filter(Boolean).join("\n\n"),
    href: `/workspace/${r.id}`,
    actions: [
      { id: "accept", label: "Accept", primary: true },
      { id: "later", label: "Later" },
      { id: "dismiss", label: "Dismiss" },
    ],
  }));
}
