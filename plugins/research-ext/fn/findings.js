// A program's findings, the newest first — by kind and status if asked; with their evidence and sources when full is true.
// lean: Checked (by the function "lean": formal is the code, leanNote what was checked) or Skipped. inputs: { program, kind?, status?, full?: "true" }
const FINDINGS = "@research-ext.i3";
const text = (v) => (v === null || v === undefined ? "" : String(v));
const program = String(inputs.program ?? "").trim().replace(/^#/, "");
if (!program) throw new Error("Which program? (program is missing)");
const kind = text(inputs.kind).trim().toLowerCase();
const status = text(inputs.status).trim().toLowerCase();
const full = inputs.full === true || String(inputs.full).toLowerCase() === "true";
const f = await zeff.database(FINDINGS);
const fc = (n) => f.cols.indexOf(n);
const all = f.rows
  .map((r, i) => ({
    id: f.ids[i],
    title: text(r[0]),
    program: text(r[fc("Program")]),
    kind: text(r[fc("Kind")]),
    status: text(r[fc("Status")]),
    statement: text(r[fc("Statement")]),
    confidence: typeof r[fc("Confidence")] === "number" ? r[fc("Confidence")] : null,
    builds: text(r[fc("Builds")]),
    updated: text(r[fc("Updated")]),
    evidence: text(r[fc("Evidence")]),
    sources: text(r[fc("Sources")]),
    lean: text(r[fc("Lean")]),
    formal: text(r[fc("Formal")]),
    leanNote: text(r[fc("LeanNote")]),
  }))
  .filter((x) => x.program === program)
  .sort((a, b) => b.updated.localeCompare(a.updated) || b.id - a.id);
const tally = (by) => all.reduce((m, x) => ((m[x[by] || "—"] = (m[x[by] || "—"] || 0) + 1), m), {});
const shown = all
  .filter((x) => (!kind || x.kind.toLowerCase() === kind) && (!status || x.status.toLowerCase() === status))
  .slice(0, 200)
  .map(({ program: _p, evidence, sources, statement, formal, ...x }) => ({
    ...x,
    statement: full ? statement : statement.slice(0, 600),
    ...(full ? { evidence, sources, formal } : { hasEvidence: !!evidence.trim() }),
  }));
// (by kind, in the order a report has them — what a view shows as sections)
const KINDS = ["Open problem", "Hypothesis", "Result", "Framework", "Definition", "Experiment", "Idea", "Reference"];
const kinds = [...KINDS, ...new Set(shown.map((x) => x.kind).filter((k) => !KINDS.includes(k)))];
return {
  program,
  count: all.length,
  byKind: tally("kind"),
  byStatus: tally("status"),
  findings: shown,
  groups: kinds.map((k) => ({ kind: k, findings: shown.filter((x) => x.kind === k) })).filter((g) => g.findings.length).map((g) => ({ ...g, count: g.findings.length })),
};
