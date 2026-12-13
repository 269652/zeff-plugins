#!/usr/bin/env node
// Writes compliance.package.json from blocks/*.html — the blocks' templates are written there (view language), the package carries
// them: `node plugins/compliance/build.mjs`, then raise the package's and the plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";

const BLOCKS = [
  {
    name: "panel",
    title: "Compliance rules",
    description: "The rules of compliance.yaml by category, each with its mark: ✓ kept (Zeff checked it), ✗ not kept (and what Zeff saw), ○ for you to tick once you follow it, ☑ ticked.",
    icon: "🛡️",
  },
];

const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const block = (name) => ({ type: "zeffBlock", attrs: { block: `compliance.${name}`, params: "{}" } });

const pkg = {
  format: 1,
  id: "compliance",
  version: "1.0.0",
  name: "Compliance",
  description: "The rules your organization asks you to follow (compliance.yaml beside Zeff), each with its mark — the header's shield, also on this page.",
  icon: "🛡️",
  localize: true,
  items: [{ id: "i1", kind: "page", title: "Compliance", icon: "🛡️", content: { type: "doc", content: [heading("Rules"), block("panel")] } }],
  blocks: BLOCKS.map((b) => ({ def: { name: `compliance.${b.name}`, title: b.title, description: b.description, icon: b.icon, params: b.params ?? [], template: read(b.name) } })),
};

fs.writeFileSync(path.join(dir, "compliance.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`compliance.package.json: ${pkg.blocks.length} blocks`);
