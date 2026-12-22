/** The sprint's figures, from its tickets and its days — pure, so the tests read it without Zeff. */

/** Where a ticket stands in the sprint: done, waiting for a test or an acceptance (to wrap up), being worked on, or not started. */
export function bucketOf(t) {
  const cat = String(t.category ?? "").toLowerCase();
  const status = String(t.status ?? "");
  if (cat === "done") return "done";
  if (/test|qa\b|abnahme|accept|review|approv|kundenabstimmung|beobachtung|verif|staging|deploy/i.test(status)) return "wrap";
  if (cat === "inprogress" || cat === "indeterminate" || /arbeit|progress|doing|entwicklung|umsetzung/i.test(status)) return "doing";
  return "open";
}

const DAY = 864e5;
/** A local day ("2026-12-22") of a moment. */
export const dayOf = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const isWorkday = (ms) => {
  const g = new Date(ms).getDay();
  return g !== 0 && g !== 6;
};
/** The workdays from (excluding the day of `from`) to the day of `to` (including it). */
export function workdaysBetween(from, to) {
  let n = 0;
  const start = new Date(dayOf(from) + "T12:00:00").getTime();
  const end = new Date(dayOf(to) + "T12:00:00").getTime();
  for (let t = start + DAY; t <= end; t += DAY) if (isWorkday(t)) n++;
  return n;
}

/**
 * The burndown: for every day of the sprint up to today, how many of its tickets were not done by its end — and the ideal line, from
 * all of them on the first day to none on the last, going down on workdays only. Rows for a chart: { day, line, n }.
 */
export function burndown(tickets, startMs, endMs, nowMs) {
  const total = tickets.length;
  const doneAt = tickets.map((t) => (t.bucket === "done" ? Date.parse(t.resolvedAt || t.updatedAt || "") || startMs : null));
  const first = new Date(dayOf(startMs) + "T12:00:00").getTime();
  const last = new Date(dayOf(endMs) + "T12:00:00").getTime();
  const days = [];
  for (let t = first; t <= last; t += DAY) days.push(t);
  const work = days.filter(isWorkday).length || 1;
  const rows = [];
  let passed = 0;
  for (const t of days) {
    const label = dayOf(t).slice(5).split("-").reverse().join(".");
    if (t !== first && isWorkday(t)) passed++;
    rows.push({ day: label, line: "Ideal", n: Math.round(Math.max(0, total * (1 - passed / Math.max(1, work - 1))) * 10) / 10 });
    if (t <= new Date(dayOf(nowMs) + "T12:00:00").getTime()) {
      const endOfDay = new Date(dayOf(t) + "T23:59:59").getTime();
      rows.push({ day: label, line: "Open", n: doneAt.filter((d) => d === null || d > endOfDay).length });
    }
  }
  return rows;
}

/** One line of what it comes to: on track, tight, behind, over — in German or English. */
export function verdict({ total, done, left, workLeft, ended }, de = false) {
  const w = (en, deText) => (de ? deText : en);
  if (!total) return { tone: "plain", text: w("No tickets in this sprint.", "Keine Tickets in diesem Sprint.") };
  if (left === 0) return { tone: "good", text: w("Everything is done.", "Alles erledigt.") };
  if (ended) return { tone: "bad", text: w(`The sprint is over — ${left} not done.`, `Der Sprint ist vorbei — ${left} nicht erledigt.`) };
  if (workLeft === 0) return { tone: "bad", text: w(`Last day — ${left} still open.`, `Letzter Tag — noch ${left} offen.`) };
  const pace = left / workLeft;
  if (pace > 2) return { tone: "bad", text: w(`${left} not done in ${workLeft} workdays — more than two a day.`, `${left} nicht erledigt in ${workLeft} Arbeitstagen — mehr als zwei pro Tag.`) };
  if (pace > 1) return { tone: "warn", text: w(`${left} not done in ${workLeft} workdays — tight.`, `${left} nicht erledigt in ${workLeft} Arbeitstagen — knapp.`) };
  return { tone: "good", text: w(`${left} not done in ${workLeft} workdays — on track.`, `${left} nicht erledigt in ${workLeft} Arbeitstagen — im Plan.`) };
}
