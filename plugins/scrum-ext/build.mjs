#!/usr/bin/env node
// Writes scrum.package.json from blocks/*.html — the blocks' templates (view language) are written there, the package carries them:
// `node plugins/scrum-ext/build.mjs`, then raise the package's and the plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";

const BLOCKS = [
  { name: "overview", title: "Sprint overview", description: "A scrum board's sprint: days left, what is done, what waits in testing or acceptance, what is open, what is on you, and its burndown.", icon: "🏃" },
  { name: "card", title: "Sprint card", description: "Today's card: the running sprint in a few lines — days left, how it stands, what is on you.", icon: "🏃" },
];

const pkg = {
  format: 1,
  id: "scrum-ext",
  version: "0.1.0",
  name: "Sprint",
  description: "The running sprint of your scrum boards at a glance: days left, what is done, what waits to be wrapped up, what is on you, and the burndown.",
  icon: "🏃",
  localize: true,
  items: [
    {
      id: "i1",
      kind: "page",
      title: "Sprint",
      icon: "🏃",
      slug: "sprint",
      content: { type: "doc", content: [{ type: "zeffBlock", attrs: { block: "scrum.overview", params: "{}" } }] },
    },
  ],
  blocks: BLOCKS.map((b) => ({ def: { name: `scrum.${b.name}`, title: b.title, description: b.description, icon: b.icon, params: [], template: read(b.name) } })),
};

fs.writeFileSync(path.join(dir, "scrum.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`scrum.package.json: ${pkg.blocks.length} blocks`);
