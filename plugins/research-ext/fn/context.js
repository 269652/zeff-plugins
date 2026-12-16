// What the researcher's rules say about a program (the values for {{ … }} in researcher.md), read fresh each time a session starts:
// the question, its status, the synthesis so far and the findings (the newest first; the rest through the function "findings").
// inputs: { key: the program's id }
const PROGRAMS = "@research-ext.i2";
const FINDINGS = "@research-ext.i3";
const SHOWN = 60;
const key = String(inputs.key ?? "").trim().replace(/^#/, "");
const progs = await zeff.database(PROGRAMS);
const at = progs.ids.findIndex((id) => String(id) === key);
if (at < 0) throw new Error(`There is no research program ${key || "(no key)"}.`);
const p = progs.rows[at];
const pc = (n) => progs.cols.indexOf(n);
const text = (v) => (v === null || v === undefined ? "" : String(v));

const f = await zeff.database(FINDINGS);
const fc = (n) => f.cols.indexOf(n);
const mine = f.rows
  .map((r, i) => ({ id: f.ids[i], title: text(r[0]), kind: text(r[fc("Kind")]), status: text(r[fc("Status")]), statement: text(r[fc("Statement")]), confidence: r[fc("Confidence")], updated: text(r[fc("Updated")]), program: text(r[fc("Program")]), lean: text(r[fc("Lean")]) }))
  .filter((x) => x.program === key)
  .sort((a, b) => b.updated.localeCompare(a.updated) || b.id - a.id);
const count = (by) => Object.entries(mine.reduce((m, x) => ((m[x[by] || "—"] = (m[x[by] || "—"] || 0) + 1), m), {})).map(([k, n]) => `${k} ${n}`).join(", ");
const one = (s, n) => s.replace(/\s+/g, " ").trim().slice(0, n);
const line = (x) => `- #${x.id} [${x.kind}${x.status ? ` · ${x.status}` : ""}${typeof x.confidence === "number" ? ` · ${x.confidence}` : ""}${x.lean === "Checked" ? " · Lean ✓" : x.lean === "Skipped" ? " · not in Lean" : ""}] ${one(x.title, 120)}${x.statement ? ` — ${one(x.statement, 240)}` : ""}`;

const synthesis = text(p[pc("Synthesis")]).trim();
return {
  program: key,
  title: text(p[0]),
  question: text(p[pc("Question")]).trim() || text(p[0]),
  status: text(p[pc("Status")]) || "Exploring",
  synthesisBlock: synthesis ? `Where the research stands (your synthesis so far):\n${synthesis.slice(0, 6000)}` : "There is no synthesis yet: this program is new, or nothing was summed up so far.",
  findingsBlock: mine.length
    ? `Findings so far: ${mine.length} (${count("kind")}; ${count("status")}). The newest ${Math.min(SHOWN, mine.length)}:\n${mine.slice(0, SHOWN).map(line).join("\n")}${mine.length > SHOWN ? `\n… and ${mine.length - SHOWN} more (function "findings").` : ""}`
    : "No findings yet.",
};
