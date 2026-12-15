/**
 * What the calendar subscriptions' lambdas share: the links kept in the setting ICAL_FEEDS (one per line, sealed — a calendar's private
 * iCal link is a key to it), an iCalendar (RFC 5545) reader — its appointments, time zones and repeating ones (RRULE, EXDATE, RDATE,
 * a single occurrence moved or cancelled) unfolded for the days asked — and the texts in German and Spanish. Reads only.
 */

export const MAX_FEEDS = 10;
export const MAX_BYTES = 5_000_000;
/** Per feed: appointments handed over, and occurrences of one repeating appointment. */
export const MAX_EVENTS = 4000;
export const MAX_OCCURRENCES = 500;
export const FEEDS_STORE = "ical-ext.feeds";
/** The days read: a month back, half a year ahead. */
export const DAYS_BACK = 31;
export const DAYS_AHEAD = 183;

const STRINGS = {
  de: {
    "No calendar links yet — add one on the page Calendar subscriptions.": "Noch keine Kalender-Links — füge einen auf der Seite Kalender-Abos hinzu.",
    "That is no calendar link (https://… or webcal://…).": "Das ist kein Kalender-Link (https://… oder webcal://…).",
    "The link was refused ({status}) — copy the calendar's private iCal link again.": "Der Link wurde abgelehnt ({status}) — kopiere den privaten iCal-Link des Kalenders noch einmal.",
    "The calendar didn't answer ({status}).": "Der Kalender hat nicht geantwortet ({status}).",
    "That is no iCal calendar (no BEGIN:VCALENDAR).": "Das ist kein iCal-Kalender (kein BEGIN:VCALENDAR).",
    "The calendar is too large (over 5 MB).": "Der Kalender ist zu groß (über 5 MB).",
    "{events} appointments from {feeds} calendars.": "{events} Termine aus {feeds} Kalendern.",
    "{failed} of {feeds} calendars couldn't be read: {error}": "{failed} von {feeds} Kalendern konnten nicht gelesen werden: {error}",
  },
  es: {
    "No calendar links yet — add one on the page Calendar subscriptions.": "Aún no hay enlaces de calendario — añade uno en la página Suscripciones de calendario.",
    "That is no calendar link (https://… or webcal://…).": "Eso no es un enlace de calendario (https://… o webcal://…).",
    "The link was refused ({status}) — copy the calendar's private iCal link again.": "El enlace fue rechazado ({status}) — copia de nuevo el enlace iCal privado del calendario.",
    "The calendar didn't answer ({status}).": "El calendario no respondió ({status}).",
    "That is no iCal calendar (no BEGIN:VCALENDAR).": "Eso no es un calendario iCal (sin BEGIN:VCALENDAR).",
    "The calendar is too large (over 5 MB).": "El calendario es demasiado grande (más de 5 MB).",
    "{events} appointments from {feeds} calendars.": "{events} citas de {feeds} calendarios.",
    "{failed} of {feeds} calendars couldn't be read: {error}": "{failed} de {feeds} calendarios no se pudieron leer: {error}",
  },
};

export function say(context, text, vars = {}) {
  const lang = String(context?.language ?? "en").slice(0, 2);
  const s = STRINGS[lang]?.[text] ?? text;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** A short, stable id of a link — the calendar's id in Zeff, without the link's secret in it. */
export function idOf(url) {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `feed-${h.toString(16).padStart(8, "0")}`;
}

/** A link as Zeff fetches it: webcal:// is https://; nothing but https. Null: no calendar link. */
export function linkOf(line) {
  const s = String(line ?? "").trim().replace(/^webcals?:\/\//i, "https://");
  try {
    const u = new URL(s);
    return u.protocol === "https:" && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The links kept (the setting ICAL_FEEDS, one per line): each with its line number, its id and its host — never shown whole. */
export function feedsOf(secret) {
  return String(secret ?? "")
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, MAX_FEEDS)
    .map((line, i) => {
      const url = linkOf(line);
      return { n: i + 1, url, id: url ? idOf(url) : `line-${i + 1}`, host: url ? new URL(url).hostname : "" };
    });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Reading iCalendar
// ---------------------------------------------------------------------------------------------------------------------------------

const unescapeText = (v) => v.replace(/\\[nN]/g, "\n").replace(/\\([,;\\])/g, "$1");

/** One content line: its name, its parameters, its value. */
function lineOf(line) {
  let quoted = false;
  let at = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ":" && !quoted) {
      at = i;
      break;
    }
  }
  if (at < 0) return null;
  const head = line.slice(0, at).split(";");
  const params = {};
  for (const p of head.slice(1)) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: head[0].toUpperCase(), params, value: line.slice(at + 1) };
}

/** The calendar's name and colour, and its appointments as written (each property kept with its parameters). */
export function parseCalendar(text) {
  const lines = String(text).replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  if (!lines.some((l) => l.trim().toUpperCase() === "BEGIN:VCALENDAR")) return null;
  const out = { name: "", color: "", tz: "", events: [] };
  const stack = [];
  let ev = null;
  for (const raw of lines) {
    const l = lineOf(raw.trimEnd());
    if (!l) continue;
    if (l.name === "BEGIN") {
      const what = l.value.trim().toUpperCase();
      stack.push(what);
      if (what === "VEVENT" && stack.length === 2) ev = { props: {}, multi: { EXDATE: [], RDATE: [], ATTENDEE: [] } };
      continue;
    }
    if (l.name === "END") {
      const what = stack.pop();
      if (what === "VEVENT" && ev) {
        out.events.push(ev);
        ev = null;
      }
      continue;
    }
    const top = stack[stack.length - 1];
    if (top === "VCALENDAR") {
      if (l.name === "X-WR-CALNAME" && !out.name) out.name = unescapeText(l.value).trim().slice(0, 80);
      else if (l.name === "X-WR-TIMEZONE") out.tz = l.value.trim();
      else if ((l.name === "X-APPLE-CALENDAR-COLOR" || l.name === "COLOR") && /^#[0-9a-f]{6}/i.test(l.value.trim())) out.color = l.value.trim().slice(0, 7);
    } else if (top === "VEVENT" && ev) {
      if (l.name in ev.multi) ev.multi[l.name].push(l);
      else if (!(l.name in ev.props)) ev.props[l.name] = l;
    }
  }
  return out;
}

// Times: a wall-clock time is kept as milliseconds "as if UTC" (its fields read with getUTC…), with what it is in: a day, floating
// (local), UTC, or a time zone.

const WINDOWS_ZONES = {
  "W. Europe Standard Time": "Europe/Berlin",
  "Central Europe Standard Time": "Europe/Budapest",
  "Romance Standard Time": "Europe/Paris",
  "GMT Standard Time": "Europe/London",
  "E. Europe Standard Time": "Europe/Bucharest",
  "FLE Standard Time": "Europe/Helsinki",
  "Russian Standard Time": "Europe/Moscow",
  "Eastern Standard Time": "America/New_York",
  "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver",
  "Pacific Standard Time": "America/Los_Angeles",
  "India Standard Time": "Asia/Kolkata",
  "China Standard Time": "Asia/Shanghai",
  "Tokyo Standard Time": "Asia/Tokyo",
  "AUS Eastern Standard Time": "Australia/Sydney",
  UTC: "UTC",
};
const formatters = new Map();
/** A zone Intl knows (an IANA name, or a Windows name Outlook writes); null: read as local time. */
export function zoneOf(tzid) {
  const name = String(tzid ?? "").replace(/^\/[^/]*\//, "").trim();
  if (!name) return null;
  for (const z of [name, WINDOWS_ZONES[name]]) {
    if (!z) continue;
    try {
      if (!formatters.has(z)) formatters.set(z, new Intl.DateTimeFormat("en-US", { timeZone: z, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      return z;
    } catch {
      /* (not a zone Intl knows) */
    }
  }
  return null;
}
function offsetMs(zone, utcMs) {
  const parts = Object.fromEntries(formatters.get(zone).formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second) - utcMs;
}
/** A wall-clock time in a zone as an instant. */
export function wallToUtc(wall, zone) {
  const guess = wall - offsetMs(zone, wall);
  return wall - offsetMs(zone, guess);
}

/** A DATE or DATE-TIME value with its parameters: { wall, kind: "date" | "floating" | "utc" | "zone", zone }. */
export function timeOf(value, params = {}, defaultZone = null) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value ?? "").trim());
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  if (!m[4] || params.VALUE === "DATE") return { wall: Date.UTC(+m[1], +m[2] - 1, +m[3]), kind: "date", zone: null };
  if (m[7]) return { wall, kind: "utc", zone: null };
  const zone = zoneOf(params.TZID) ?? (params.TZID ? null : defaultZone);
  return zone ? { wall, kind: "zone", zone } : { wall, kind: "floating", zone: null };
}

/** The same moment kind, another wall time. */
const at = (t, wall) => ({ ...t, wall });
/** An instant to compare occurrences by (a day: its date; floating: as written). */
const instantOf = (t) => (t.kind === "zone" ? wallToUtc(t.wall, t.zone) : t.wall);

const two = (n) => String(n).padStart(2, "0");
const dayText = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
};
/** What events.save takes: a day, a local time as written, or an instant (it turns that into local time). */
export function textOf(t) {
  if (t.kind === "date") return dayText(t.wall);
  if (t.kind === "floating") {
    const d = new Date(t.wall);
    return `${dayText(t.wall)}T${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
  }
  return new Date(t.kind === "utc" ? t.wall : wallToUtc(t.wall, t.zone)).toISOString();
}

/** An iCalendar DURATION in milliseconds (P1D, PT1H30M, P2W, -PT15M). */
export function durationOf(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v ?? "").trim());
  if (!m) return null;
  const ms = ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 86400 + +(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000;
  return m[1] === "-" ? -ms : ms;
}

// Repeating appointments (RRULE): the occurrences' wall times, from the first one, in order.

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const DAY = 86400000;

export function ruleOf(value) {
  const r = Object.fromEntries(String(value ?? "").split(";").map((p) => p.split("=")).filter((p) => p.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(r.FREQ)) return null;
  const list = (v) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
  return {
    freq: r.FREQ,
    interval: Math.max(1, Math.min(1000, parseInt(r.INTERVAL ?? "1", 10) || 1)),
    count: r.COUNT ? Math.max(0, parseInt(r.COUNT, 10) || 0) : null,
    until: r.UNTIL ?? null,
    byDay: list(r.BYDAY).map((d) => {
      const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(d);
      return m ? { n: m[1] ? parseInt(m[1], 10) : 0, day: WEEKDAYS.indexOf(m[2].toUpperCase()) } : null;
    }).filter(Boolean),
    byMonthDay: list(r.BYMONTHDAY).map((x) => parseInt(x, 10)).filter((x) => x && Math.abs(x) <= 31),
    byMonth: list(r.BYMONTH).map((x) => parseInt(x, 10)).filter((x) => x >= 1 && x <= 12),
    bySetPos: list(r.BYSETPOS).map((x) => parseInt(x, 10)).filter((x) => x && Math.abs(x) <= 366),
  };
}

/** The days of a month a rule picks (wall times at the first's time of day), in order. */
function daysInMonth(y, mo, rule, first) {
  const time = first % DAY;
  const len = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  let days = [];
  if (rule.byDay.length) {
    for (const { n, day } of rule.byDay) {
      const all = [];
      for (let d = 1; d <= len; d++) if (new Date(Date.UTC(y, mo, d)).getUTCDay() === day) all.push(d);
      if (!n) days.push(...all);
      else {
        const pick = n > 0 ? all[n - 1] : all[all.length + n];
        if (pick) days.push(pick);
      }
    }
    if (rule.byMonthDay.length) days = days.filter((d) => rule.byMonthDay.some((x) => (x > 0 ? x : len + 1 + x) === d));
  } else if (rule.byMonthDay.length) days = rule.byMonthDay.map((x) => (x > 0 ? x : len + 1 + x)).filter((d) => d >= 1 && d <= len);
  else {
    const d = new Date(first).getUTCDate();
    if (d <= len) days = [d];
  }
  days = [...new Set(days)].sort((a, b) => a - b);
  if (rule.bySetPos.length) days = rule.bySetPos.map((p) => (p > 0 ? days[p - 1] : days[days.length + p])).filter(Boolean).sort((a, b) => a - b);
  return days.map((d) => Date.UTC(y, mo, d) + time);
}

/**
 * The wall times of a repeating appointment's occurrences between `from` and `end` (wall times), its first at `first`, at most `max`:
 * UNTIL and COUNT as the rule says. COUNT counts from the first, so such a rule is unfolded from there; one without jumps to the days
 * asked (a daily one begun years ago).
 */
export function occurrences(first, rule, untilWall, from, end, max = MAX_OCCURRENCES) {
  const out = [];
  let counted = 0;
  const take = (w) => {
    if (w < first) return true;
    if (untilWall !== null && w > untilWall) return false;
    if (rule.count !== null && counted >= rule.count) return false;
    if (w > end) return false;
    counted++;
    if (w >= from) out.push(w);
    return out.length < max;
  };
  const f = new Date(first);
  const time = first % DAY;
  const okMonth = (w) => !rule.byMonth.length || rule.byMonth.includes(new Date(w).getUTCMonth() + 1);
  // (periods to skip: none with a COUNT; else up to the one before the days asked)
  const behind = rule.count !== null || from <= first ? 0 : Math.max(0, Math.floor(
    rule.freq === "DAILY" ? (from - first) / DAY / rule.interval
    : rule.freq === "WEEKLY" ? (from - first) / (7 * DAY) / rule.interval
    : rule.freq === "MONTHLY" ? ((new Date(from).getUTCFullYear() - f.getUTCFullYear()) * 12 + new Date(from).getUTCMonth() - f.getUTCMonth()) / rule.interval
    : (new Date(from).getUTCFullYear() - f.getUTCFullYear()) / rule.interval) - 1);
  outer: for (let i = behind; i < behind + 5000; i++) {
    let cands = [];
    if (rule.freq === "DAILY") {
      const w = first + i * rule.interval * DAY;
      if (okMonth(w) && (!rule.byDay.length || rule.byDay.some((b) => b.day === new Date(w).getUTCDay())) && (!rule.byMonthDay.length || rule.byMonthDay.includes(new Date(w).getUTCDate()))) cands = [w];
      else if (w > end) break;
    } else if (rule.freq === "WEEKLY") {
      // (weeks from Monday)
      const monday = first - ((f.getUTCDay() + 6) % 7) * DAY - time + i * rule.interval * 7 * DAY;
      const days = rule.byDay.length ? rule.byDay.map((b) => b.day) : [f.getUTCDay()];
      cands = [...new Set(days)].map((d) => monday + ((d + 6) % 7) * DAY + time).filter(okMonth).sort((a, b) => a - b);
      if (monday > end) break;
    } else if (rule.freq === "MONTHLY") {
      const mo = f.getUTCMonth() + i * rule.interval;
      const y = f.getUTCFullYear() + Math.floor(mo / 12);
      if (Date.UTC(y, mo % 12, 1) > end) break;
      if (!rule.byMonth.length || rule.byMonth.includes((mo % 12) + 1)) cands = daysInMonth(y, mo % 12, rule, first);
    } else {
      const y = f.getUTCFullYear() + i * rule.interval;
      if (Date.UTC(y, 0, 1) > end) break;
      const months = rule.byMonth.length ? rule.byMonth.map((m) => m - 1) : [f.getUTCMonth()];
      for (const mo of months) {
        if (!rule.byDay.length && !rule.byMonthDay.length) {
          const d = Date.UTC(y, mo, f.getUTCDate()) + time;
          if (new Date(d).getUTCMonth() === mo) cands.push(d);
        } else cands.push(...daysInMonth(y, mo, rule, first));
      }
      cands.sort((a, b) => a - b);
    }
    for (const w of cands) if (!take(w)) break outer;
  }
  return out.slice(0, max);
}

// Appointments: what events.save keeps, of the days asked.

const nameOf = (l) => {
  if (!l) return "";
  const cn = l.params?.CN ? l.params.CN.trim() : "";
  const mail = String(l.value ?? "").replace(/^mailto:/i, "").trim();
  return (cn || mail).slice(0, 200);
};
const text = (l, max) => (l ? unescapeText(l.value).trim().slice(0, max) : "");

/**
 * A calendar's appointments of the days from…to (YYYY-MM-DD, to not included), each occurrence of a repeating one on its own
 * (id: its UID and when it was meant to be), a moved occurrence where it went, a cancelled one left out.
 */
export function appointmentsOf(cal, calendarId, from, to) {
  const fromWall = Date.parse(`${from}T00:00:00Z`);
  const toWall = Date.parse(`${to}T00:00:00Z`);
  const defaultZone = zoneOf(cal.tz);
  const byUid = new Map();
  for (const e of cal.events) {
    const uid = text(e.props.UID, 300) || `${text(e.props.SUMMARY, 80)}@${e.props.DTSTART?.value ?? ""}`;
    const g = byUid.get(uid) ?? { master: null, moved: [] };
    if (e.props["RECURRENCE-ID"]) g.moved.push(e);
    else if (!g.master) g.master = e;
    byUid.set(uid, g);
  }
  const out = [];
  const one = (e, uid, id, start, end) => {
    const status = String(e.props.STATUS?.value ?? "").trim().toUpperCase();
    if (status === "CANCELLED") return;
    // (of the days asked: what begins in them — the rest is another read's)
    if (start.wall < fromWall || start.wall >= toWall) return;
    const transparent = String(e.props.TRANSP?.value ?? "").trim().toUpperCase() === "TRANSPARENT";
    const url = text(e.props.URL, 1000);
    out.push({
      calendar: calendarId,
      id,
      title: text(e.props.SUMMARY, 300) || "(no title)",
      start: textOf(start),
      end: textOf(end),
      allDay: start.kind === "date",
      location: text(e.props.LOCATION, 300),
      description: text(e.props.DESCRIPTION, 2000),
      showAs: transparent ? "free" : status === "TENTATIVE" ? "tentative" : "busy",
      organizer: nameOf(e.props.ORGANIZER),
      attendees: e.multi.ATTENDEE.slice(0, 50).map(nameOf).filter(Boolean),
      ...(/^https?:\/\//.test(url) ? { url } : {}),
    });
  };
  const lengthOf = (e, start) => {
    const end = e.props.DTEND ? timeOf(e.props.DTEND.value, e.props.DTEND.params, defaultZone) : null;
    if (end && end.wall >= start.wall) return end.kind === start.kind || start.kind === "date" ? end.wall - start.wall : instantOf(end) - instantOf(start);
    const d = durationOf(e.props.DURATION?.value);
    return d !== null && d >= 0 ? d : start.kind === "date" ? DAY : 0;
  };
  for (const [uid, g] of byUid) {
    const movedAt = new Map();
    for (const m of g.moved) {
      const rid = timeOf(m.props["RECURRENCE-ID"].value, m.props["RECURRENCE-ID"].params, defaultZone);
      if (rid) movedAt.set(instantOf(rid), m);
    }
    const e = g.master;
    const start = e ? timeOf(e.props.DTSTART?.value, e.props.DTSTART?.params, defaultZone) : null;
    if (!e || !start) {
      // (only moved occurrences of a series this feed doesn't hold: each where it went)
      for (const [when, m] of movedAt) {
        const s = timeOf(m.props.DTSTART?.value, m.props.DTSTART?.params, defaultZone);
        if (s) one(m, uid, `${uid}#${when}`, s, at(s, s.wall + lengthOf(m, s)));
      }
      continue;
    }
    const length = lengthOf(e, start);
    const rule = e.props.RRULE ? ruleOf(e.props.RRULE.value) : null;
    if (!rule && !e.multi.RDATE.length) {
      one(e, uid, uid, start, at(start, start.wall + length));
      continue;
    }
    let untilWall = null;
    if (rule?.until) {
      const u = timeOf(rule.until, {}, null);
      // (an UNTIL in UTC, for a time in a zone: as that zone's wall time)
      untilWall = u ? (u.kind === "utc" && start.kind === "zone" ? u.wall + offsetMs(start.zone, u.wall) : u.wall) : null;
    }
    const walls = rule ? occurrences(start.wall, rule, untilWall, fromWall - DAY, toWall + DAY) : [start.wall];
    for (const l of e.multi.RDATE) for (const v of l.value.split(",")) {
      const r = timeOf(v, l.params, defaultZone);
      if (r) walls.push(r.kind === start.kind || start.kind === "date" ? r.wall : start.kind === "zone" && r.kind === "utc" ? r.wall + offsetMs(start.zone, r.wall) : r.wall);
    }
    const skipped = new Set();
    for (const l of e.multi.EXDATE) for (const v of l.value.split(",")) {
      const x = timeOf(v, l.params, defaultZone);
      if (x) skipped.add(start.kind === "date" ? Date.UTC(new Date(x.wall).getUTCFullYear(), new Date(x.wall).getUTCMonth(), new Date(x.wall).getUTCDate()) : instantOf(x));
    }
    for (const w of [...new Set(walls)].sort((a, b) => a - b).slice(0, MAX_OCCURRENCES)) {
      const s = at(start, w);
      const key = instantOf(s);
      if (skipped.has(key)) continue;
      const moved = movedAt.get(key);
      if (moved) {
        movedAt.delete(key);
        const ms = timeOf(moved.props.DTSTART?.value, moved.props.DTSTART?.params, defaultZone);
        if (ms) one(moved, uid, `${uid}#${key}`, ms, at(ms, ms.wall + lengthOf(moved, ms)));
        continue;
      }
      one(e, uid, `${uid}#${key}`, s, at(s, w + length));
    }
    // (an occurrence moved here from a day the rule didn't unfold — before the days asked, or past the occurrences' limit)
    for (const [key, m] of movedAt) {
      const ms = timeOf(m.props.DTSTART?.value, m.props.DTSTART?.params, defaultZone);
      if (ms) one(m, uid, `${uid}#${key}`, ms, at(ms, ms.wall + lengthOf(m, ms)));
    }
  }
  return out.slice(0, MAX_EVENTS);
}

/** The days read, from today's: a month back, half a year ahead (YYYY-MM-DD, to not included). */
export function daysRead(now = new Date()) {
  const d = (n) => {
    const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    return `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`;
  };
  return { from: d(-DAYS_BACK), to: d(DAYS_AHEAD) };
}
