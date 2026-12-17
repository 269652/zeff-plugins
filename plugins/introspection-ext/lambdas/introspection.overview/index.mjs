/**
 * How Zeff is used, from what it notes about its own use (usage_days, usage_events: names and counts only): what the
 * Introspection page shows, what its weekly look hands the AI (`brief` — one line per thing, names and numbers), and the
 * hints for the pages where something is slow or fails (`hints`). It reads; it changes nothing.
 *
 * event: { days?: 30, known?: [{ key, status, title }] } — known: what was suggested besides its own rows (the flow's proposals,
 * decided or not), so that the AI never suggests it again.
 */
import { digest } from "./digest.mjs";

const SUGGESTIONS = "@introspection-ext.i2";

export async function handler(event, context) {
  const zeff = context.zeff;
  const days = Math.max(1, Math.min(90, Math.floor(Number(event?.days) || 30)));
  const from = `-${days - 1} days`;
  const q = async (sql, params = [], limit = 2000) => (await zeff.call("core.sql.query", { sql, params, limit })).rows;

  const totals = await q("select kind, sum(n) n, sum(fails) fails, sum(ms) ms, count(distinct day) days from usage_days where day >= date('now', 'localtime', ?) group by kind", [from]);
  const pages = await q("select name, ref, sum(n) n, sum(ms) ms, count(distinct day) days, max(day) last from usage_days where kind = 'page' and day >= date('now', 'localtime', ?) group by name, ref order by n desc", [from], 500);
  const things = await q(
    "select kind, name, ref, via, sum(n) n, sum(fails) fails, sum(ms) ms, count(distinct day) days, max(day) last from usage_days where kind in ('flow', 'lambda', 'action', 'tool', 'ai', 'error') and day >= date('now', 'localtime', ?) group by kind, name, ref, via",
    [from],
    5000,
  );
  const hours = await q("select hour, count(*) n from usage_events where kind = 'page' and day >= date('now', 'localtime', ?) group by hour", [from], 24);
  // (one page after another within two minutes, three times or more: a way you often go)
  const paths = await q(
    `select pname, pref, name, ref, count(*) n from (
       select name, ref, at, lag(name) over (order by id) pname, lag(ref) over (order by id) pref, lag(at) over (order by id) pat
       from usage_events where kind = 'page' and day >= date('now', 'localtime', ?)
     ) where pname is not null and (pname != name or pref != ref) and (julianday(at) - julianday(pat)) * 86400 <= 120
     group by pname, pref, name, ref having count(*) >= 3 order by n desc`,
    [from],
    12,
  );
  const since = (await q("select min(day) since from usage_days", [], 1))[0]?.since ?? null;
  // (the trail: what was done in order — names and numbers only — for the routines, the back and forth, what was taken back or tried again: trail.mjs)
  const trail = await q("select at, day, kind, name, ref, via, ok from usage_events where day >= date('now', 'localtime', ?) and kind in ('page', 'action', 'flow', 'lambda', 'undo') order by id", [from], 20000);

  // The names: the menu's apps, the Workspace's top pages, and the pages that were opened (titles only — never what a page says).
  const safe = async (name, input, fallback) => {
    try {
      return await zeff.call(name, input);
    } catch {
      return fallback;
    }
  };
  const refs = [...new Set([...pages, ...things, ...paths.flatMap((p) => [{ ref: p.ref }, { ref: p.pref }]), ...trail.filter((e) => e.kind === "page")].map((r) => Number(r.ref)).filter((n) => n > 0))].slice(0, 500);
  const apps = (await safe("apps.list", {}, { apps: [] })).apps ?? [];
  const top = (await safe("pages.titles", { top: true }, { pages: [] })).pages ?? [];
  const opened = refs.length ? ((await safe("pages.titles", { ids: refs }, { pages: [] })).pages ?? []) : [];
  const rows = ((await safe("db.query", { database: SUGGESTIONS, limit: 300 }, { rows: [] })).rows ?? []).map((r) => ({ key: String(r.Key ?? ""), status: String(r.Status ?? ""), title: String(r.title ?? "") }));
  const told = (Array.isArray(event?.known) ? event.known : []).filter((k) => k && typeof k === "object").slice(0, 300).map((k) => ({ key: String(k.key ?? ""), status: String(k.status ?? ""), title: String(k.title ?? "") }));
  // (a row and the proposal it came from: once — the row says more)
  const known = [...rows, ...told.filter((k) => !rows.some((r) => r.key === k.key))];

  return digest({ days, since, totals, pages, things, hours, paths, trail, apps, top, opened, known, language: context.language ?? "en" });
}
