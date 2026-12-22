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
const heading = (t) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: t }] });
const use = (block, params = {}) => ({ type: "zeffBlock", attrs: { block, params: JSON.stringify(params) } });

const pkg = {
  format: 1,
  id: "proactive-ext",
  version: "0.3.0",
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
          heading("What is this?"),
          text("A thin strip right under the header, on every page: “✨ Next:” and a few buttons. They are the pages you usually open next from where you are — one click instead of looking for them. When you sit down again after a break, the first button (↩) takes you back to where you stopped."),
          text("Zeff learns this only from which pages you open and when. Nothing you write or read on them is used. × on the right of the strip hides it for a day."),
          heading("What it has learned so far"),
          use("proactive.learned"),
          heading("Smarter buttons with AI (optional)"),
          text("If you allow it, a small AI model picks the most helpful of those pages for right now and names them by what you would do there (“Plan the day” instead of “Board”). It only chooses among your pages, can't do anything itself and is asked at most once per page and hour. To switch it on: open “Quick steps: a small model's picks” below and allow it to use the AI. A small or local model is enough (Settings → AI → Quick steps)."),
        ],
      },
    },
    { id: "i2", parent: "i1", kind: "page", title: "Quick steps: a small model's picks", icon: "⚡", flow: flow("ideas") },
    {
      id: "i3",
      parent: "i1",
      kind: "database",
      title: "Quick steps shown",
      icon: "👁️",
      schema: {
        titleName: "Step",
        properties: [
          { id: "href", name: "Href", type: "text" },
          { id: "page", name: "Page", type: "text" },
          { id: "at", name: "At", type: "text" },
          { id: "day", name: "Day", type: "text" },
          { id: "taken", name: "Taken", type: "select", options: [{ id: "o0", name: "yes", color: "green" }, { id: "o1", name: "no", color: "gray" }] },
        ],
        views: [{ id: "table", name: "What was shown, and taken", type: "table", filter: { op: "and", rules: [] }, sorts: [], hidden: [] }],
      },
    },
  ],
  blocks: [
    {
      def: {
        name: "proactive.bar",
        title: "Quick steps",
        description: "Mind's thought, softly, and the steps that would help from the page you are at (the flow proactive.ideas: the small model's picks, else trail.next's) — learning from what you take: what you never take is left out, and it gets quiet when you take hardly anything.",
        icon: "✨",
        params: [{ name: "path", type: "text", required: true, help: "The address you are at" }],
        template: read("bar"),
      },
    },
    {
      def: {
        name: "proactive.learned",
        title: "What Quick steps has learned",
        description: "The pages you open most (trail.next's often), as buttons — or that it needs a few days first.",
        icon: "✨",
        params: [],
        template: read("learned"),
      },
    },
  ],
};

fs.writeFileSync(path.join(dir, "proactive.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`proactive.package.json: ${pkg.blocks.length} block`);
