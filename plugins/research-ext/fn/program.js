// A program's synthesis (where the research stands, in a few paragraphs) and its status: Exploring, Paused or Done.
// inputs: { program, synthesis?, status? }
const PROGRAMS = "@research-ext.i2";
const STATUSES = ["Exploring", "Paused", "Done"];
const program = String(inputs.program ?? "").trim().replace(/^#/, "");
const progs = await zeff.database(PROGRAMS);
const at = progs.ids.findIndex((id) => String(id) === program);
if (at < 0) throw new Error(`There is no research program ${program || "(program is missing)"}.`);
const fields = {};
if (inputs.status !== undefined && inputs.status !== null && String(inputs.status).trim()) {
  const w = String(inputs.status).trim().toLowerCase();
  const hit = STATUSES.find((s) => s.toLowerCase() === w);
  if (!hit) throw new Error(`"${String(inputs.status).slice(0, 40)}" is no status (there are: ${STATUSES.join(", ")}).`);
  fields.Status = hit;
}
if (typeof inputs.synthesis === "string" && inputs.synthesis.trim()) {
  fields.Synthesis = inputs.synthesis.trim().slice(0, 40000);
  fields.SynthesisAt = new Date().toISOString().slice(0, 19).replace("T", " ");
}
if (!Object.keys(fields).length) throw new Error("Give the synthesis or the status.");
await zeff.updateRow(PROGRAMS, progs.ids[at], fields);
const sc = progs.cols.indexOf("Status");
return { program, status: fields.Status ?? String(progs.rows[at][sc] ?? ""), synthesis: fields.Synthesis ? fields.Synthesis.length : null };
