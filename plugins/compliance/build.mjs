#!/usr/bin/env node
// Writes compliance.package.json from blocks/*.html and the gathering flow below — the blocks' templates are written there (view
// language), the package carries them: `node plugins/compliance/build.mjs`, then raise the package's and the plugin's version so
// installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";
const VERSION = "1.4.1";

const BLOCKS = [
  {
    name: "panel",
    title: "Compliance rules",
    description: "The rules in force by category, each with its mark: ✓ kept (Zeff checked it), ✗ not kept (and what Zeff saw), ○ for you to tick once you follow it, ☑ ticked — and the button that gathers them from Confluence.",
    icon: "🛡️",
  },
];

// What Confluence is searched for when the block gives no words of its own.
const WORDS = "Compliance, Datenschutz, data protection, privacy, Copilot, KI-Richtlinie, AI policy, Passwort, password, Informationssicherheit, information security, Pflichtschulung, mandatory training, Software";

const PROMPT = `You read a company's Confluence pages (below) and write down the general compliance rules every employee has to follow: data protection, AI tools, credentials and passwords, software and devices, mandatory courses, security. Leave out rules for one client or one project, and anything that is only news.

For each rule give:
- id: short, lower-case words with dashes. Where a rule is one of the current rules (their ids and titles below), keep its id — the user's ticks stay with it.
- category: the id of one of your categories (ai, data-protection, credentials, software, training, security, other — or one the pages call for).
- title: a few words. rule: what it asks, in one or two plain sentences. quote: the page's own words, shortened with … — never invented.
- sources: the pages it comes from (title, url, updated — exactly as the pages below give them).
- link: where a rule asks to do something at an address (a course, a form), that address.
- check: every one of these checks that shows in Zeff itself that (a part of) the rule is kept — copied exactly, a list where several fit (each must hold): for ai.providers, \`only\` is the AI tool the rules approve; for ai.reach, \`systems\` the internal systems the rule names (gitlab, jira, confluence). Check whatever Zeff can check — a rule only the person can keep (a course, reporting an incident) has no check: the user ticks it.

Checks Zeff has:
{{ steps.checks.list | json }}

The current rules (keep their ids): {{ steps.now.ids | json }}

Give the company's name as the pages give it, the categories you used (id, label), and at most 40 rules, the most important first. Write titles and rules in English.

The pages:

{{ steps.found.digest }}`;

const SCHEMA = {
  type: "object",
  properties: {
    company: { type: "string" },
    categories: { type: "array", items: { type: "object", properties: { id: { type: "string" }, label: { type: "string" } }, required: ["id", "label"] } },
    rules: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          category: { type: "string" },
          title: { type: "string" },
          rule: { type: "string" },
          quote: { type: "string" },
          link: { type: "string" },
          check: { type: "array", items: { type: "object", properties: { do: { type: "string" }, with: { type: "object" }, is: { type: "string" } }, required: ["do", "is"] } },
          sources: { type: "array", items: { type: "object", properties: { title: { type: "string" }, url: { type: "string" }, updated: { type: "string" } }, required: ["url"] } },
        },
        required: ["id", "category", "title", "rule"],
      },
    },
  },
  required: ["rules"],
};

const GATHER = {
  name: "compliance.gather",
  title: "Gather the rules from Confluence",
  description: "Your company's compliance pages read from Confluence (as you, with the Confluence token), the general rules written down by the AI (Settings → AI: Compliance — gather), the checks Zeff can make attached, kept as this account's rules; your ticks stay.",
  inputs: [{ name: "words", type: "text" }],
  nodes: [
    { id: "now", kind: "action", action: "compliance.rules", input: { marks: false } },
    { id: "checks", kind: "action", action: "compliance.checks", input: {} },
    { id: "found", kind: "action", action: "confluence.search", input: { words: `{{ input.words | default('${WORDS}') }}`, limit: 20, text: true, maxChars: 120000 } },
    { id: "none", kind: "if", when: "{{ not steps.found.count }}", then: [{ id: "stop", kind: "fail", message: "Confluence found no pages for these words — try others (Search words)." }], else: [] },
    { id: "ai", kind: "action", action: "ai.json", input: { task: "compliance.gather", minutes: 15, prompt: PROMPT, schema: SCHEMA } },
    { id: "save", kind: "action", action: "compliance.save", input: { rules: "{{ steps.ai }}", from: "Confluence", matched: true } },
    { id: "done", kind: "return", value: { count: "{{ steps.save.count }}", checked: "{{ steps.save.checked }}", pages: "{{ steps.found.count }}" } },
  ],
  requested: { ai: true, commands: ["compliance.save"] },
  triggers: [{ kind: "manual" }],
};

const MATCH_PROMPT = `A company's compliance rules are written down; Zeff checks some of them itself. Below are the rules it can't check yet, and the checks Zeff can make. For each rule, give every check that shows in Zeff that (a part of) the rule is kept — copied exactly, a list where several fit (each must hold): for ai.providers, \`only\` is the AI tool the rules approve; for ai.reach, \`systems\` the internal systems the rule names (gitlab, jira, confluence); for ai.instructions, \`says\` the rule in the words to tell the AI agents. A rule only the person can keep (a course, reporting an incident) gets no check — leave it out. A check that shows something beside the rule doesn't fit.

Checks Zeff has:
{{ steps.checks.list | json }}

All the rules (their ids and titles — which AI tool they approve, for one):
{{ steps.now.ids | json }}

The rules to match:
{{ steps.now.toMatch | json }}`;

const MATCH_SCHEMA = {
  type: "object",
  properties: {
    rules: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          check: { type: "array", items: { type: "object", properties: { do: { type: "string" }, with: { type: "object" }, is: { type: "string" } }, required: ["do", "is"] } },
        },
        required: ["id", "check"],
      },
    },
  },
  required: ["rules"],
};

// Zeff learned checks since the rules were written down (an update): the rules it can't check yet matched with them — no new gathering.
// Every six hours by itself, only when there is something to match (compliance.rules: matched); the panel's button at once.
const MATCH = {
  name: "compliance.match",
  title: "Match the rules with Zeff's checks",
  description: "When Zeff has learned checks since the rules were gathered: the AI matches the rules Zeff can't check yet with them (Settings → AI: Compliance — match) — no new gathering, your ticks stay. Runs by itself every six hours, and only when there is something new to match.",
  inputs: [],
  nodes: [
    { id: "now", kind: "action", action: "compliance.rules", input: { marks: false } },
    { id: "same", kind: "if", when: "{{ steps.now.matched }}", then: [{ id: "nothing", kind: "return", value: { ran: false, attached: 0 } }], else: [] },
    { id: "checks", kind: "action", action: "compliance.checks", input: {} },
    { id: "ai", kind: "action", action: "ai.json", input: { task: "compliance.match", minutes: 5, prompt: MATCH_PROMPT, schema: MATCH_SCHEMA } },
    { id: "attach", kind: "action", action: "compliance.attach", input: { rules: "{{ steps.ai.rules }}" } },
    { id: "done", kind: "return", value: { ran: true, attached: "{{ steps.attach.attached }}", what: "{{ steps.attach.what }}" } },
  ],
  requested: { ai: true, commands: ["compliance.attach"] },
  triggers: [{ kind: "manual" }, { kind: "schedule", everyMinutes: 360 }],
};

const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const para = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
const block = (name) => ({ type: "zeffBlock", attrs: { block: `compliance.${name}`, params: "{}" } });

const pkg = {
  format: 1,
  id: "compliance",
  version: VERSION,
  name: "Compliance",
  description: "The rules your organization asks you to follow — gathered from Confluence, or compliance.yaml beside Zeff —, each with its mark: the header's shield, also on this page.",
  icon: "🛡️",
  localize: true,
  items: [
    { id: "i1", kind: "page", title: "Compliance", icon: "🛡️", content: { type: "doc", content: [heading("Rules"), block("panel")] } },
    { id: "i2", parent: "i1", kind: "page", title: "Gather the rules from Confluence", icon: "🔎", content: { type: "doc", content: [para("The flow behind “Gather from Confluence”: the pages found, the rules written down by the AI, kept.")] }, flow: GATHER },
    { id: "i3", parent: "i1", kind: "page", title: "Match the rules with Zeff's checks", icon: "🧩", content: { type: "doc", content: [para("The flow behind “Find what Zeff can check”: when Zeff has learned checks since the rules were gathered, the AI matches the rules Zeff can't check yet with them — every six hours by itself, only when there is something new.")] }, flow: MATCH },
  ],
  blocks: BLOCKS.map((b) => ({ def: { name: `compliance.${b.name}`, title: b.title, description: b.description, icon: b.icon, params: b.params ?? [], template: read(b.name) } })),
};

fs.writeFileSync(path.join(dir, "compliance.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`compliance.package.json: ${pkg.blocks.length} blocks, ${pkg.items.filter((i) => i.flow).length} flows`);
