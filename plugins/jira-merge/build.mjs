#!/usr/bin/env node
// Writes jira-merge.package.json from blocks/*.html and the merge flow below — the block's template is written there (view language),
// the package carries it: `node plugins/jira-merge/build.mjs`, then raise the package's and the plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";
const VERSION = "1.0.1";

const BLOCKS = [
  {
    name: "merge",
    title: "Merge Jira tickets",
    description: "The dialog of “Merge into one ticket” (the bar over a Jira board's ticked rows): the tickets, the collective ticket's title, description, project and type — proposed, to change — and the button that creates it in Jira with one sub-task per ticket, each linked to its original.",
    icon: "🧩",
    params: [
      { name: "rows", type: "text", required: true, help: "The rows ticked: their ids, \"12,13\"" },
      { name: "db", type: "text", required: true, help: "The database they are in (a Jira board's)" },
    ],
  },
];

// The collective ticket and its sub-tasks, created in Jira on the dialog's click: what the proposal says (lambda jira-merge.proposal —
// your words where you wrote some), the collective ticket first (in the project, with the labels of a ticket of it: on the same board),
// then one sub-task per ticket (linked to it). A sub-task Jira refuses is said, the others are made.
const MERGE = {
  name: "jira-merge.merge",
  title: "Merge Jira tickets into one",
  description: "Creates in Jira a collective ticket for the tickets of the rows ticked, with one sub-task per ticket, each linked to its original ticket — title, description, project and type as written in the dialog, else as proposed. The original tickets stay as they are.",
  inputs: [
    { name: "db", type: "text" },
    { name: "rows", type: "text" },
    { name: "project", type: "text" },
    { name: "type", type: "text" },
    { name: "title", type: "text" },
    { name: "body", type: "text" },
  ],
  nodes: [
    { id: "p", kind: "action", action: "lambda.invoke", input: { name: "jira-merge.proposal", event: { db: "{{ input.db }}", rows: "{{ input.rows }}", project: "{{ input.project }}", type: "{{ input.type }}", title: "{{ input.title }}", body: "{{ input.body }}" } } },
    { id: "nothing", kind: "if", when: "{{ not steps.p.ok }}", then: [{ id: "stop", kind: "fail", message: "{{ steps.p.error }}" }], else: [] },
    { id: "parent", kind: "action", action: "jira.create", input: { ticket: "{{ steps.p.project }}", like: "{{ steps.p.like }}", summary: "{{ steps.p.title }}", body: "{{ steps.p.body }}", issueType: "{{ steps.p.type }}" } },
    {
      id: "subs",
      kind: "foreach",
      items: "{{ steps.p.tickets }}",
      as: "x",
      max: 100,
      nodes: [{ id: "sub", kind: "action", action: "jira.create", input: { ticket: "{{ x.key }}", parent: "{{ steps.parent.key }}", summary: "{{ x.title }}", body: "{{ x.body }}" }, onError: "continue" }],
    },
    // (each the same shape for the dialog: its key, or why Jira refused it)
    { id: "list", kind: "script", code: "return (input.subs || []).map((s) => ({ key: (s && s.key) || '', error: (s && s.error) || '' }));", input: { subs: "{{ steps.subs }}" } },
    { id: "done", kind: "return", value: { key: "{{ steps.parent.key }}", url: "{{ steps.parent.url }}", title: "{{ steps.p.title }}", subtasks: "{{ steps.list }}" } },
  ],
  requested: { send: true },
  triggers: [{ kind: "manual" }],
};

const para = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });

const pkg = {
  format: 1,
  id: "jira-merge",
  version: VERSION,
  // (no app of its own: the plumbing of the board's “Merge into one ticket” — under the Workspace's System folder)
  place: "system",
  name: "Jira merge",
  description: "Several Jira tickets as one: a collective ticket with a sub-task per ticket, each linked to its original — from the tickets ticked on a Jira board in the Workspace.",
  icon: "🧩",
  localize: true,
  items: [
    { id: "i1", kind: "page", title: "Jira merge", icon: "🧩", content: { type: "doc", content: [para("Tick tickets on a Jira board in the Workspace, then “Merge into one ticket” in the bar over them: the dialog proposes the collective ticket, the button creates it with a sub-task per ticket.")] } },
    { id: "i2", parent: "i1", kind: "page", title: "Merge Jira tickets into one", icon: "🧩", content: { type: "doc", content: [para("The flow behind the dialog's button: the collective ticket, then one sub-task per ticket, each linked to its original.")] }, flow: MERGE },
  ],
  blocks: BLOCKS.map((b) => ({ def: { name: `jira-merge.${b.name}`, title: b.title, description: b.description, icon: b.icon, params: b.params ?? [], template: read(b.name) } })),
};

fs.writeFileSync(path.join(dir, "jira-merge.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`jira-merge.package.json: ${pkg.blocks.length} blocks, ${pkg.items.filter((i) => i.flow).length} flows`);
