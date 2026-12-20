#!/usr/bin/env node
// Writes proactive.package.json from blocks/*.html (view language): `node plugins/proactive-ext/build.mjs`, then raise the package's and
// the plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";
const flow = (name) => JSON.parse(fs.readFileSync(path.join(dir, "flows", `${name}.json`), "utf8"));
const text = (t) => ({ type: "paragraph", content: [{ type: "text", text: t }] });

const pkg = {
  format: 1,
  id: "proactive-ext",
  version: "0.2.0",
  name: "Quick steps",
  description: "A strip under the header with what you usually do next, read from what you did.",
  icon: "✨",
  localize: true,
  items: [
    {
      id: "i1",
      kind: "page",
      title: "Quick steps",
      icon: "✨",
      content: {
        type: "doc",
        content: [
          text("Under the header, on every page, Zeff shows where you usually go from there — read from the pages you opened, nothing else. At the start of a sitting it offers where you stopped (↩). × hides the strip for a day."),
          { type: "zeffBlock", attrs: { block: "proactive.bar", params: JSON.stringify({ path: "/" }) } },
          text("With an AI set up, a small model picks and names the most helpful of them for right now (Settings → AI → Quick steps: a small or local model is enough). It only picks among the pages above — it never makes up an address or does anything itself — and is asked at most once per page and hour."),
        ],
      },
    },
    { id: "i2", parent: "i1", kind: "page", title: "Quick steps: a small model's picks", icon: "⚡", flow: flow("ideas") },
  ],
  blocks: [
    {
      def: {
        name: "proactive.bar",
        title: "Quick steps",
        description: "Where you usually go from the page you are at: the small model's picks (the flow proactive.ideas) when there is an AI, else trail.next's — a chip for each, ↩ for where you stopped last time. Draws nothing until there is a habit.",
        icon: "✨",
        params: [{ name: "path", type: "text", required: true, help: "The address you are at" }],
        template: read("bar"),
      },
    },
  ],
};

fs.writeFileSync(path.join(dir, "proactive.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`proactive.package.json: ${pkg.blocks.length} block`);
