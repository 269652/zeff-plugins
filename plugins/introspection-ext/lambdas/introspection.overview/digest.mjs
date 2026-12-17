/**
 * The analysis itself, on what index.mjs read — no Zeff calls here, so it can be tried with any numbers.
 *
 * Thresholds (change them here):
 *  - failing:   failed at least twice and in at least a fifth of its runs
 *  - slow:      a view waited for it at least 5 times, 1.5 s or more on average
 *  - repeated:  clicked 5 times or more a day, on at least 3 days
 *  - unused:    in the menu or at the Workspace's top, not opened once in the days looked at
 */
import { patterns } from "./trail.mjs";

export const LIMITS = { failRate: 0.2, failMin: 2, slowMs: 1500, slowMin: 5, clicksPerDay: 5, clickDays: 3 };

const sum = (list, f) => list.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const minutes = (ms) => Math.round((Number(ms) || 0) / 60000);
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const seconds = (ms) => Math.round((Number(ms) || 0) / 100) / 10;

export function digest({ days, since, totals, pages, things, hours, paths, trail = [], apps, top, opened, known, language }) {
  const total = Object.fromEntries(totals.map((t) => [t.kind, t]));
  const title = new Map(opened.map((p) => [String(p.id), p]));
  const menu = [...apps].sort((a, b) => b.href.length - a.href.length);
  const appOf = (route) => menu.find((a) => route === a.href || route.startsWith(`${a.href}/`) || route.startsWith(`${a.href}?`));

  /** A page as a person names it — and as the AI may hear it (a row's own title isn't said: its database is). */
  const pageName = (name, ref) => {
    const p = ref ? title.get(String(ref)) : null;
    if (p) return { label: p.kind === "row" ? p.title || p.dbTitle : p.title, said: p.kind === "row" ? `a row of “${p.dbTitle}”` : `“${p.title}”`, href: p.href, icon: p.icon || "" };
    const app = appOf(name);
    return { label: app ? app.label : name, said: app ? `“${app.label}” (${name})` : name, href: name.includes("[") ? "" : name, icon: "" };
  };

  // --- what you use ---------------------------------------------------------------------------------------------------
  const used = pages.map((p) => ({ ...pageName(p.name, p.ref), route: p.name, ref: p.ref || "", n: p.n, minutes: minutes(p.ms), days: p.days, last: p.last }));
  const views = sum(pages, (p) => p.n);

  // --- what you never open ---------------------------------------------------------------------------------------------
  const openedRoutes = pages.map((p) => p.name);
  const openedRefs = new Set(pages.filter((p) => p.ref).map((p) => String(p.ref)));
  const unused = [
    ...apps.filter((a) => !openedRoutes.some((r) => r === a.href || r.startsWith(`${a.href}/`) || r.startsWith(`${a.href}?`))).map((a) => ({ label: a.label, said: `“${a.label}” (${a.href}, plugin ${a.plugin})`, href: a.href, kind: "app" })),
    ...top.filter((p) => !openedRefs.has(String(p.id))).map((p) => ({ label: p.title, said: `“${p.title}” (a Workspace page)`, href: p.href, kind: "page" })),
  ];

  // --- what ran: one line per thing, its ways of starting added up ---------------------------------------------------
  const byThing = new Map();
  for (const t of things) {
    const k = `${t.kind}|${t.name}`;
    const e = byThing.get(k) ?? { kind: t.kind, name: t.name, n: 0, fails: 0, ms: 0, days: 0, last: "", clicks: 0, clickDays: 0, viewN: 0, viewMs: 0, clockN: 0, pages: new Map() };
    e.n += t.n;
    e.fails += t.fails;
    e.ms += t.ms;
    e.days = Math.max(e.days, t.days);
    e.last = t.last > e.last ? t.last : e.last;
    if (t.via === "click") (e.clicks += t.n), (e.clickDays = Math.max(e.clickDays, t.days));
    if (t.via === "view") (e.viewN += t.n), (e.viewMs += t.ms);
    if (t.via === "schedule") e.clockN += t.n;
    if (t.ref) {
      const p = e.pages.get(String(t.ref)) ?? { n: 0, fails: 0, ms: 0, viewN: 0, viewMs: 0 };
      p.n += t.n;
      p.fails += t.fails;
      p.ms += t.ms;
      if (t.via === "view") (p.viewN += t.n), (p.viewMs += t.ms);
      e.pages.set(String(t.ref), p);
    }
    byThing.set(k, e);
  }
  const ran = [...byThing.values()];
  const failing = ran
    .filter((t) => t.fails >= LIMITS.failMin && t.fails / t.n >= LIMITS.failRate)
    .map((t) => ({ kind: t.kind, name: t.name, n: t.n, fails: t.fails, rate: pct(t.fails, t.n), last: t.last }))
    .sort((a, b) => b.fails - a.fails);
  const slow = ran
    .filter((t) => t.viewN >= LIMITS.slowMin && t.viewMs / t.viewN >= LIMITS.slowMs)
    .map((t) => ({ kind: t.kind, name: t.name, n: t.viewN, seconds: seconds(t.viewMs / t.viewN), waited: minutes(t.viewMs) }))
    .sort((a, b) => b.waited - a.waited || b.seconds - a.seconds);
  const repeated = ran
    .filter((t) => (t.kind === "flow" || t.kind === "action") && t.clickDays >= LIMITS.clickDays && t.clicks / t.clickDays >= LIMITS.clicksPerDay)
    .map((t) => ({ kind: t.kind, name: t.name, clicks: t.clicks, days: t.clickDays, perDay: Math.round(t.clicks / t.clickDays), byClock: t.clockN > 0 }))
    .sort((a, b) => b.clicks - a.clicks);

  // --- the hints: what is slow or fails on one page, said on that page -------------------------------------------------
  const hints = [];
  for (const t of ran) {
    for (const [ref, p] of t.pages) {
      const page = title.get(ref);
      if (!page) continue;
      if (p.viewN >= LIMITS.slowMin && p.viewMs / p.viewN >= LIMITS.slowMs)
        hints.push({ key: `introspection.slow.${ref}.${t.name}`, page: "/workspace/[id]", ref, weight: p.viewMs, text: `This page waits about ${seconds(p.viewMs / p.viewN)} s for “${t.name}” each time it loads — ${p.viewN} times in the last ${days} days.` });
      if (p.fails >= LIMITS.failMin && p.fails / p.n >= LIMITS.failRate)
        hints.push({ key: `introspection.fails.${ref}.${t.name}`, page: "/workspace/[id]", ref, weight: p.fails * 60000, text: `“${t.name}” failed ${p.fails} of ${p.n} times on this page in the last ${days} days.` });
    }
  }
  hints.sort((a, b) => b.weight - a.weight);

  // --- when, and the ways you go ---------------------------------------------------------------------------------------
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, "0")}`, n: Number(hours.find((x) => Number(x.hour) === h)?.n ?? 0) }));
  const ways = paths.map((p) => ({ from: pageName(p.pname, p.pref), to: pageName(p.name, p.ref), n: p.n })).map((w) => ({ from: w.from.label, to: w.to.label, saidFrom: w.from.said, saidTo: w.to.said, n: w.n }));

  // --- the trail: routines, back and forth, taken back, tried again ------------------------------------------------------
  const found = patterns(trail);
  const stepName = (s) => (s.kind === "page" ? pageName(s.name, s.ref) : { label: s.name, said: `${s.kind} ${s.name}` });
  const routines = found.routines.map((r) => ({ steps: r.steps.map((s) => stepName(s).label).join(" → "), said: r.steps.map((s) => stepName(s).said).join(" → "), times: r.times, days: r.days }));
  const backForth = found.backForth.map((r) => ({ a: pageName(r.a.name, r.a.ref).label, b: pageName(r.b.name, r.b.ref).label, saidA: pageName(r.a.name, r.a.ref).said, saidB: pageName(r.b.name, r.b.ref).said, times: r.times }));

  const runs = sum(ran.filter((t) => t.kind !== "error"), (t) => t.n);
  const fails = sum(ran, (t) => t.fails);
  const figures = {
    views,
    minutes: minutes(total.page?.ms),
    activeDays: total.page?.days ?? 0,
    runs,
    fails,
    failRate: pct(fails, runs),
    aiSteps: total.ai?.n ?? 0,
    toolCalls: total.tool?.n ?? 0,
  };

  // --- for the AI: one line per thing (a line of a secret source is left out of a prompt as a whole) ------------------
  const line = (list, n, f) => list.slice(0, n).map(f);
  const brief = [
    `Looked at: the last ${days} days${since ? ` (noted since ${since})` : ""}. ${views} page views on ${figures.activeDays} days, about ${figures.minutes} minutes in view. ${runs} runs of flows, functions and actions, ${fails} failed. ${figures.aiSteps} AI steps, ${figures.toolCalls} tool calls by agents.`,
    "",
    "MOST USED PAGES (views, minutes in view, days used):",
    ...line(used, 15, (p) => `- ${p.said}: ${p.n} views, ${p.minutes} min, ${p.days} days`),
    "",
    "NEVER OPENED in this time, though there:",
    ...(unused.length ? line(unused, 25, (u) => `- ${u.said}`) : ["- (nothing)"]),
    "",
    "FAILING (runs, failed):",
    ...(failing.length ? line(failing, 12, (f) => `- ${f.kind} ${f.name}: ${f.n} runs, ${f.fails} failed (${f.rate} %)`) : ["- (nothing)"]),
    "",
    "SLOW when a page loads (times waited for, seconds on average):",
    ...(slow.length ? line(slow, 12, (s) => `- ${s.kind} ${s.name}: ${s.n} times, ${s.seconds} s`) : ["- (nothing)"]),
    "",
    "CLICKED AGAIN AND AGAIN (clicks, on how many days):",
    ...(repeated.length ? line(repeated, 12, (r) => `- ${r.kind} ${r.name}: ${r.clicks} clicks on ${r.days} days (${r.perDay} a day)${r.byClock ? ", also runs by the clock" : ""}`) : ["- (nothing)"]),
    "",
    "WAYS OFTEN GONE (one page right after another):",
    ...(ways.length ? line(ways, 10, (w) => `- ${w.saidFrom} → ${w.saidTo}: ${w.n} times`) : ["- (nothing)"]),
    "",
    "ROUTINES (the same steps one after another, by hand — times, on how many days):",
    ...(routines.length ? line(routines, 8, (r) => `- ${r.said}: ${r.times} times on ${r.days} days`) : ["- (nothing)"]),
    "",
    "BACK AND FORTH between two pages (A → B → A → B):",
    ...(backForth.length ? line(backForth, 6, (b) => `- ${b.saidA} ⇄ ${b.saidB}: ${b.times} times`) : ["- (nothing)"]),
    "",
    "TAKEN BACK within two minutes (undo right after it):",
    ...(found.undone.length ? line(found.undone, 6, (u) => `- ${u.kind} ${u.name}: ${u.times} times`) : ["- (nothing)"]),
    "",
    "FAILED AND STARTED AGAIN within two minutes:",
    ...(found.retried.length ? line(found.retried, 6, (u) => `- ${u.kind} ${u.name}: ${u.times} times`) : ["- (nothing)"]),
    "",
    `BUSIEST HOURS: ${[...byHour].sort((a, b) => b.n - a.n).slice(0, 4).filter((h) => h.n).map((h) => `${h.hour}:00 (${h.n})`).join(", ") || "—"}`,
    "",
    "ALREADY SUGGESTED (do not suggest these again — the user's answer in brackets):",
    ...(known.filter((k) => k.key).length ? known.filter((k) => k.key).slice(0, 60).map((k) => `- ${k.key} [${k.status || "New"}]: ${k.title}`) : ["- (nothing yet)"]),
  ].join("\n");

  return {
    days,
    since,
    language,
    empty: views === 0 && runs === 0,
    figures,
    used: used.slice(0, 12),
    unused: unused.slice(0, 30),
    failing: failing.slice(0, 12),
    slow: slow.slice(0, 12),
    repeated: repeated.slice(0, 12),
    ways: ways.slice(0, 10),
    routines,
    backForth,
    undone: found.undone,
    retried: found.retried,
    sittings: found.sittings,
    hours: byHour,
    hints: hints.slice(0, 6).map(({ weight: _w, ...h }) => h),
    known: known.filter((k) => k.key).map((k) => k.key),
    brief,
  };
}
