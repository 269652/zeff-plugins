// A program's report, in Markdown, from its synthesis and findings: what was asked, where it stands, the open problems, the hypotheses
// by how they stand (verified, supported, open, falsified), the results, frameworks and definitions, experiments, ideas and every source.
// Kept in the program's Report (it is written anew each time). inputs: { program }
const PROGRAMS = "@research-ext.i2";
const FINDINGS = "@research-ext.i3";
const text = (v) => (v === null || v === undefined ? "" : String(v));
const program = String(inputs.program ?? "").trim().replace(/^#/, "");
const progs = await zeff.database(PROGRAMS);
const at = progs.ids.findIndex((id) => String(id) === program);
if (at < 0) throw new Error(`There is no research program ${program || "(program is missing)"}.`);
const p = progs.rows[at];
const pc = (n) => progs.cols.indexOf(n);

const f = await zeff.database(FINDINGS);
const fc = (n) => f.cols.indexOf(n);
const mine = f.rows
  .map((r, i) => ({ id: f.ids[i], title: text(r[0]), program: text(r[fc("Program")]), kind: text(r[fc("Kind")]), status: text(r[fc("Status")]), statement: text(r[fc("Statement")]).trim(), evidence: text(r[fc("Evidence")]).trim(), sources: text(r[fc("Sources")]).trim(), confidence: r[fc("Confidence")], builds: text(r[fc("Builds")]).trim(), updated: text(r[fc("Updated")]), lean: text(r[fc("Lean")]), formal: text(r[fc("Formal")]).trim(), leanNote: text(r[fc("LeanNote")]).trim() }))
  .filter((x) => x.program === program && x.status !== "Retracted")
  .sort((a, b) => a.id - b.id);

const MARK = { Verified: "✅ verified", Supported: "🟡 supported, not proved", Open: "⬜ open", Falsified: "❌ falsified" };
const item = (x, withEvidence = true) => {
  const head = `### ${x.title}\n\n*#${x.id}${x.status ? ` · ${MARK[x.status] || x.status}` : ""}${typeof x.confidence === "number" ? ` · confidence ${x.confidence}` : ""}${x.lean === "Checked" ? " · ✓ checked in Lean" : ""}*`;
  const parts = [head, x.statement];
  if (withEvidence && x.evidence) parts.push(`**Evidence.** ${x.evidence}`);
  if (x.lean === "Checked" && x.formal) parts.push(`**In Lean** (${x.leanNote}):\n\n\`\`\`lean\n${x.formal}\n\`\`\``);
  if (x.builds) parts.push(`*Builds on ${x.builds.split(/[,\s]+/).filter(Boolean).map((b) => `#${b}`).join(", ")}.*`);
  return parts.filter(Boolean).join("\n\n");
};
const section = (title, list, withEvidence = true) => (list.length ? [`## ${title}`, ...list.map((x) => item(x, withEvidence))].join("\n\n") : "");
const ofKind = (...kinds) => mine.filter((x) => kinds.includes(x.kind));
const hyp = ofKind("Hypothesis");
const order = ["Verified", "Supported", "Open", "Falsified"];
hyp.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.id - b.id);

const sources = [...new Set(mine.flatMap((x) => x.sources.split("\n").map((s) => s.trim()).filter(Boolean)))];
const refs = ofKind("Reference");
const today = new Date().toISOString().slice(0, 10);
const report = [
  `# ${text(p[0])}`,
  `*Research program · compiled ${today} · ${mine.length} findings · ${text(p[pc("Status")]) || "Exploring"}*`,
  text(p[pc("Question")]).trim() ? `> ${text(p[pc("Question")]).trim().replace(/\n/g, "\n> ")}` : "",
  text(p[pc("Synthesis")]).trim() ? `## Where it stands\n\n${text(p[pc("Synthesis")]).trim()}` : "",
  section("Open problems", ofKind("Open problem")),
  section("Hypotheses", hyp),
  section("Results", ofKind("Result")),
  section("Frameworks and definitions", ofKind("Framework", "Definition")),
  section("Experiments", ofKind("Experiment")),
  section("Ideas", ofKind("Idea")),
  refs.length || sources.length ? [`## Sources`, ...refs.map((x) => `- ${x.title}${x.statement ? ` — ${x.statement.replace(/\s+/g, " ").slice(0, 300)}` : ""}`), ...sources.map((s) => `- ${s}`)].join("\n") : "",
  `---\n\n*Statuses: verified — proved, or checked exhaustively where the claim is finite (✓ checked in Lean: its proof compiled by Lean 4 against Mathlib, no sorry, only Lean's standard axioms); supported — evidence (numerical, heuristic, partial) but no proof; falsified — a counterexample or a disproof. Written by an AI researcher: check before you rely on it.*`,
]
  .filter(Boolean)
  .join("\n\n");
await zeff.updateRow(PROGRAMS, progs.ids[at], { Report: report.slice(0, 120000), Compiled: new Date().toISOString().slice(0, 19).replace("T", " ") });
return { program, findings: mine.length, chars: report.length, cut: report.length > 120000 };
