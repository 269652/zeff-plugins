// A finding of a research program kept — or one of its findings changed (by its id; only what is given changes).
// A finding marked Verified or Falsified needs its evidence (the proof, the computation and its output, the counterexample, the source):
// a claim without it stays Open or Supported. Checked in Lean is only what the function "lean" checked; lean: "Skipped" says it can't be
// stated in Lean and Mathlib (why: in the evidence). A changed statement loses its Lean check.
// inputs: { program, id?, kind?, title?, statement?, status?, evidence?, sources?, confidence?, builds?, lean?: "Skipped" | "" }
const PROGRAMS = "@research-ext.i2";
const FINDINGS = "@research-ext.i3";
const KINDS = ["Open problem", "Hypothesis", "Result", "Idea", "Definition", "Framework", "Experiment", "Reference"];
const STATUSES = ["Open", "Supported", "Verified", "Falsified", "Retracted"];
const text = (v) => (v === null || v === undefined ? "" : String(v));
const given = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const pick = (v, list, what) => {
  const w = String(v).trim().toLowerCase();
  const hit = list.find((x) => x.toLowerCase() === w);
  if (!hit) throw new Error(`"${String(v).slice(0, 40)}" is no ${what} (there are: ${list.join(", ")}).`);
  return hit;
};

const program = String(inputs.program ?? "").trim().replace(/^#/, "");
const progs = await zeff.database(PROGRAMS);
if (!progs.ids.some((id) => String(id) === program)) throw new Error(`There is no research program ${program || "(program is missing)"}.`);

const fields = {};
if (given(inputs.title)) fields.Finding = text(inputs.title).trim().slice(0, 300);
if (given(inputs.kind)) fields.Kind = pick(inputs.kind, KINDS, "kind");
if (given(inputs.status)) fields.Status = pick(inputs.status, STATUSES, "status");
if (given(inputs.statement)) fields.Statement = text(inputs.statement).slice(0, 40000);
if (given(inputs.evidence)) fields.Evidence = text(inputs.evidence).slice(0, 40000);
if (given(inputs.sources)) fields.Sources = (Array.isArray(inputs.sources) ? inputs.sources.join("\n") : text(inputs.sources)).slice(0, 6000);
if (given(inputs.builds)) fields.Builds = (Array.isArray(inputs.builds) ? inputs.builds.join(", ") : text(inputs.builds)).replace(/#/g, "").slice(0, 300);
if (given(inputs.confidence)) {
  const c = Number(inputs.confidence);
  if (!Number.isFinite(c) || c < 0 || c > 1) throw new Error("confidence is a number from 0 to 1.");
  fields.Confidence = Math.round(c * 100) / 100;
}
if (inputs.lean !== undefined && inputs.lean !== null) {
  const l = String(inputs.lean).trim().toLowerCase();
  if (l === "checked") throw new Error('Only the function "lean" marks a finding checked in Lean — call it with the proof, the theorems and the finding.');
  if (l !== "skipped" && l !== "") throw new Error('lean is "Skipped" (it can\'t be stated in Lean and Mathlib — say why in the evidence) or "" (not decided).');
  fields.Lean = l === "skipped" ? "Skipped" : "";
}
fields.Updated = new Date().toISOString().slice(0, 19).replace("T", " ");

const f = await zeff.database(FINDINGS);
const fc = (n) => f.cols.indexOf(n);
if (given(inputs.id)) {
  const id = String(inputs.id).trim().replace(/^#/, "");
  const at = f.ids.findIndex((x) => String(x) === id);
  if (at < 0 || text(f.rows[at][fc("Program")]) !== program) throw new Error(`Program ${program} has no finding #${id}.`);
  const row = f.rows[at];
  const status = fields.Status ?? text(row[fc("Status")]);
  if ((status === "Verified" || status === "Falsified") && !(fields.Evidence ?? text(row[fc("Evidence")])).trim()) throw new Error(`#${id} can't be ${status} without its evidence: give the proof, the computation and its output, or the counterexample.`);
  // (what was checked in Lean is the statement then: a new one is not checked)
  if (fields.Statement !== undefined && fields.Statement !== text(row[fc("Statement")]) && text(row[fc("Lean")]) === "Checked") Object.assign(fields, { Lean: "", LeanNote: `(was checked — the statement changed since) ${text(row[fc("LeanNote")])}`.slice(0, 1000) });
  await zeff.updateRow(FINDINGS, f.ids[at], fields);
  return { id: f.ids[at], program, made: false, title: fields.Finding ?? text(row[0]), kind: fields.Kind ?? text(row[fc("Kind")]), status };
}
if (!fields.Finding) throw new Error("A new finding needs its title (or give id to change one).");
if (!fields.Kind) throw new Error(`A new finding needs its kind: ${KINDS.join(", ")}.`);
if (!fields.Statement) throw new Error("A new finding needs its statement — precise enough that someone else could check it.");
fields.Status ??= fields.Kind === "Hypothesis" || fields.Kind === "Open problem" ? "Open" : "Supported";
if ((fields.Status === "Verified" || fields.Status === "Falsified") && !fields.Evidence) throw new Error(`A finding can't be ${fields.Status} without its evidence: give the proof, the computation and its output, or the counterexample.`);
fields.Program = program;
const made = await zeff.addRow(FINDINGS, fields);
return { id: made.id, program, made: true, title: fields.Finding, kind: fields.Kind, status: fields.Status };
