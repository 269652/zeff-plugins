#!/usr/bin/env node
// Writes team-setup.package.json from blocks/*.html — the blocks' templates are written there (view language), the package carries
// them: `node plugins/team-setup/build.mjs`, then raise the package's and the plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";

const BLOCKS = [
  { name: "jira-connect", title: "Jira & Confluence", description: "The setup step for Jira and Confluence: their addresses, then signed in in the automation Chrome (watched for a while after a sign-in page is opened) and the tokens Zeff makes there.", icon: "🔑" },
  { name: "jira-boards", title: "Jira boards", description: "The setup step for the team's Jira boards: found by name, ticked, followed.", icon: "📋" },
  { name: "gitlab-projects", title: "GitLab projects", description: "The setup step for GitLab: its address (from .env), the sign-in checked by itself, the team's projects cloned next to Zeff with their Jira board.", icon: "🦊" },
  { name: "mcp-connect", title: "Agents' MCP", description: "The setup step for the agents' MCP servers: Figma given to the agent programs and signed in, Jira's server (Zeff gives it with its token) checked.", icon: "🔌" },
  { name: "agents-board", title: "Agents board", description: "The setup step for the agents board: the board, and how a ticket gets to the agents.", icon: "🤖" },
  { name: "agents-board-card", title: "Agents board card", description: "Today's card for someone new: the agents board and how a ticket gets there, until “Got it”.", icon: "🤖" },
  {
    name: "how-it-works",
    title: "How a ticket gets to the agents",
    description: "The four steps from a Jira ticket to the agents' work, checked by you.",
    icon: "🤖",
    params: [{ name: "compact", type: "boolean", default: "false", help: "Smaller (a card)" }],
  },
];

const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const block = (name) => ({ type: "zeffBlock", attrs: { block: `team-setup.${name}`, params: "{}" } });

const pkg = {
  format: 1,
  id: "team-setup",
  version: "1.0.2",
  name: "Team setup",
  description: "A team's guided setup: Jira and Confluence, the team's boards, GitLab and its projects, the agents' MCP servers, the agents board — the setup assistant's steps, also on this page.",
  icon: "🧭",
  localize: true,
  items: [
    {
      id: "i1",
      kind: "page",
      title: "Team setup",
      icon: "🧭",
      content: { type: "doc", content: [heading("Jira & Confluence"), block("jira-connect"), heading("Jira boards"), block("jira-boards"), heading("GitLab projects"), block("gitlab-projects"), heading("Agents' MCP"), block("mcp-connect"), heading("Agents board"), block("agents-board")] },
    },
  ],
  blocks: BLOCKS.map((b) => ({ def: { name: `team-setup.${b.name}`, title: b.title, description: b.description, icon: b.icon, params: b.params ?? [], template: read(b.name) } })),
};

fs.writeFileSync(path.join(dir, "team-setup.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`team-setup.package.json: ${pkg.blocks.length} blocks`);
