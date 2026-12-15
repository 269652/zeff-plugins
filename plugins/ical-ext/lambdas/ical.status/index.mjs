import { FEEDS_STORE, MAX_FEEDS, feedsOf } from "./lib.mjs";

/** The links kept, each with what the last read said of it — for the page. Asks no calendar. */
export async function handler(_event, context) {
  const feeds = feedsOf(context.secrets.ICAL_FEEDS);
  let rows = [];
  try {
    const r = await context.zeff.call("store.query", { store: FEEDS_STORE, limit: 100 });
    rows = Array.isArray(r?.rows) ? r.rows : [];
  } catch {
    rows = [];
  }
  const byId = new Map(rows.map((x) => [x.id, x]));
  // (full: as many links as are read — one more would be kept but never read)
  const lines = String(context.secrets.ICAL_FEEDS ?? "").split(/\r?\n/).filter((x) => x.trim()).length;
  return {
    count: feeds.length,
    full: lines >= MAX_FEEDS,
    max: MAX_FEEDS,
    feeds: feeds.map((f) => {
      const last = byId.get(f.id);
      return { n: f.n, id: f.id, host: f.host || "?", name: last?.name || f.host || "?", events: last?.events ?? 0, error: last?.error ?? (f.url ? "" : "not a link"), syncedAt: last?.synced_at ?? "", read: !!last };
    }),
  };
}
