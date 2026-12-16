// The autopilot's next message for a research program (manifest chats[].autopilot): what to do next, from where the program stands —
// begin it; sum up and compile once enough has changed since the last synthesis; take the hypothesis worked on least recently
// (an open one: try to falsify it first; a supported one: try to prove it); give an open problem its hypotheses; else widen the search.
// A paused or finished program stops the autopilot. inputs: { key: the program's id, used: tokens of the last hour, budget: per hour }
const PROGRAMS = "@research-ext.i2";
const FINDINGS = "@research-ext.i3";
const SUM_UP_AFTER = 6;
const text = (v) => (v === null || v === undefined ? "" : String(v));
const key = String(inputs.key ?? "").trim().replace(/^#/, "");
const progs = await zeff.database(PROGRAMS);
const at = progs.ids.findIndex((id) => String(id) === key);
if (at < 0) return { stop: true, why: `there is no research program ${key}` };
const p = progs.rows[at];
const pc = (n) => progs.cols.indexOf(n);
const status = text(p[pc("Status")]) || "Exploring";
if (status === "Done") return { stop: true, why: "the program is done" };
if (status === "Paused") return { stop: true, why: "the program is paused" };
const title = text(p[0]);
const question = text(p[pc("Question")]).trim() || title;

const f = await zeff.database(FINDINGS);
const fc = (n) => f.cols.indexOf(n);
const mine = f.rows
  .map((r, i) => ({ id: f.ids[i], title: text(r[0]), program: text(r[fc("Program")]), kind: text(r[fc("Kind")]), status: text(r[fc("Status")]), builds: text(r[fc("Builds")]), updated: text(r[fc("Updated")]), lean: text(r[fc("Lean")]) }))
  .filter((x) => x.program === key && x.status !== "Retracted");

const used = Number(inputs.used) || 0;
const budget = Number(inputs.budget) || 0;
const pace = budget && used > budget * 0.8 ? " This hour's token budget is nearly spent: keep this step small, record what you have." : "";
const close = ` Record every result with "record" as you go (statement, evidence, sources, status). Keep to what the person asked last, if they steered the program.${pace}`;

if (!mine.length) {
  return {
    title: `Research: ${title}`.slice(0, 200),
    message: `(Autopilot) Begin research program ${key}: “${question}”. First survey what is known (search, read the primary sources), then record the open problems you find and your first precise hypotheses.${close}`,
  };
}

const since = text(p[pc("SynthesisAt")]);
const changed = mine.filter((x) => !since || x.updated > since).length;
if (changed >= SUM_UP_AFTER) {
  return { message: `(Autopilot) ${changed} findings are new or changed since the last synthesis. Re-read them ("findings"), update the synthesis with "program" (where it stands, what is settled, what is open, what to do next), then "compile" the report.${close}` };
}

const worked = (a, b) => a.updated.localeCompare(b.updated) || a.id - b.id;
const hyp = mine.filter((x) => x.kind === "Hypothesis" && (x.status === "Open" || x.status === "Supported")).sort(worked)[0];
if (hyp) {
  const how =
    hyp.status === "Open"
      ? "Try to falsify it first: look for a counterexample (\"compute\", small cases, extreme cases, the literature). If none turns up, look for a proof or for evidence"
      : "It is supported but not proved: look for a proof (or the gap that keeps it from one), a sharper form, or the case where it breaks — a proof in Lean (\"lean\") where Mathlib can state it";
  return { message: `(Autopilot) Hypothesis #${hyp.id} “${hyp.title}” (${hyp.status}). ${how}. Change its status only with the evidence for it; a new idea or a sharper hypothesis on the way is a finding of its own.${close}` };
}

const asked = new Set(mine.filter((x) => x.kind === "Hypothesis").flatMap((x) => x.builds.split(/[,\s]+/).filter(Boolean)));
const problem = mine.filter((x) => x.kind === "Open problem" && x.status === "Open" && !asked.has(String(x.id))).sort(worked)[0];
if (problem) {
  return { message: `(Autopilot) Open problem #${problem.id} “${problem.title}” has no hypothesis yet. State one or two precise, checkable hypotheses for it (builds: ${problem.id}) and begin with the most promising.${close}` };
}

// (proved by hand: checked in Lean where it can be stated there)
const formal = mine.filter((x) => x.status === "Verified" && (x.kind === "Result" || x.kind === "Hypothesis") && !x.lean).sort(worked)[0];
if (formal) {
  return { message: `(Autopilot) #${formal.id} “${formal.title}” is verified by hand, not in Lean. State it in Lean 4 with Mathlib and check its proof with "lean" (theorems, finding: ${formal.id}); if Mathlib can't state it yet, record it with lean: "Skipped" and say why in its evidence.${close}` };
}

return { message: `(Autopilot) The hypotheses so far are settled. Widen the program around “${question}”: new open problems it raises, connections to other fields, a framework or definitions that would organise what you found — or, if it is exhausted, say so in the synthesis and set the program Done with "program".${close}` };
