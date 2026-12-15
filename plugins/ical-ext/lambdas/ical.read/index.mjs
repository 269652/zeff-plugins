import { MAX_BYTES, appointmentsOf, daysRead, feedsOf, parseCalendar, say } from "./lib.mjs";

/**
 * Every calendar link read: its appointments of the days read, for events.save. A link that fails is said with its host (never the
 * link — it is a key to the calendar); the others are read all the same. What each gave is for the page (the store feeds).
 */
export async function handler(_event, context) {
  const feeds = feedsOf(context.secrets.ICAL_FEEDS);
  const { from, to } = daysRead();
  const now = new Date().toISOString();
  // (none left: known empty — the sync's events.save lets the calendars of links removed go)
  if (!feeds.length) return { ok: false, message: say(context, "No calendar links yet — add one on the page Calendar subscriptions."), from, to, calendars: [], events: [], known: [], feeds: [] };
  const calendars = [];
  const events = [];
  const info = [];
  for (const f of feeds) {
    const row = { id: f.id, n: f.n, host: f.host, name: f.host, events: 0, error: "", synced_at: now };
    info.push(row);
    try {
      if (!f.url) throw new Error(say(context, "That is no calendar link (https://… or webcal://…)."));
      const r = await fetch(f.url, { headers: { accept: "text/calendar, text/plain;q=0.5" }, redirect: "follow" });
      if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 410) throw new Error(say(context, "The link was refused ({status}) — copy the calendar's private iCal link again.", { status: r.status }));
      if (!r.ok) throw new Error(say(context, "The calendar didn't answer ({status}).", { status: r.status }));
      const body = await r.text();
      if (body.length > MAX_BYTES) throw new Error(say(context, "The calendar is too large (over 5 MB)."));
      const cal = parseCalendar(body);
      if (!cal) throw new Error(say(context, "That is no iCal calendar (no BEGIN:VCALENDAR)."));
      row.name = cal.name || f.host;
      const mine = appointmentsOf(cal, f.id, from, to);
      row.events = mine.length;
      calendars.push({ id: f.id, name: row.name, ...(cal.color ? { color: cal.color } : {}) });
      events.push(...mine);
    } catch (e) {
      row.error = String(e?.message ?? e).replace(/https?:\/\/\S+/g, f.host).slice(0, 300);
    }
  }
  const failed = info.filter((x) => x.error);
  const message = failed.length
    ? say(context, "{failed} of {feeds} calendars couldn't be read: {error}", { failed: failed.length, feeds: info.length, error: failed.map((x) => `${x.host}: ${x.error}`).join(" · ") })
    : say(context, "{events} appointments from {feeds} calendars.", { events: events.length, feeds: info.length });
  // (a calendar that couldn't be read isn't handed over, but known: what Zeff has of it stays until it can be read; a link removed isn't known — its calendar goes)
  return { ok: failed.length < info.length, message, from, to, calendars, events, known: feeds.map((f) => f.id), feeds: info };
}
