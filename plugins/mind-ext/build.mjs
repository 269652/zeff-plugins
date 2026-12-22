#!/usr/bin/env node
// Writes mind.package.json from blocks/*.html and flows/*.json (view language, flows): `node plugins/mind-ext/build.mjs`, then raise the
// package's and the plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";
const flow = (name) => JSON.parse(fs.readFileSync(path.join(dir, "flows", `${name}.json`), "utf8"));
const text = (t) => ({ type: "paragraph", content: [{ type: "text", text: t }] });
const select = (id, name, options) => ({ id, name, type: "select", options: options.map((o, i) => ({ id: `o${i}`, name: o, color: i ? "gray" : "indigo" })) });
const heading = (t) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: t }] });

const pkg = {
  format: 1,
  id: "mind-ext",
  version: "0.5.0",
  name: "Mind",
  description: "An assistant beside you: a sidebar that folds into a round button — what you seem to be doing, a thought that helps, and working through your todos with you.",
  icon: "🧠",
  localize: true,
  items: [
    {
      id: "i1",
      kind: "page",
      title: "Mind",
      icon: "🧠",
      content: {
        type: "doc",
        content: [
          heading("What is this?"),
          text("The 🧠 in the header. Click it, and it says what you seem to be doing right now, one thought that might help — a next step, something not to forget — and a few quick buttons. It is not a chat: it is one current state that changes as you work. When it has a thought, the 🧠 becomes 💡; a red dot means something is overdue."),
          heading("What it looks at"),
          text("The page you are at, the pages you usually go to next, what is due today and what agents ask you — their titles, never what is written on a page. A small AI model (Haiku, or the one you choose in Settings → AI → Mind) thinks about that, at most once per page and quarter of an hour. Everything it sent is listed in Settings → AI. Its buttons only lead to your own pages and todos; it does nothing by itself."),
          heading("Thinking out loud (cowork)"),
          text("With 👥 Cowork switched on in the 🎙 panel, Mind may also act: tell you one useful thing, ask you a short question, or answer what you said — out loud, through the voice conversation. What you say to Zeff comes back to it: it takes it in and responds when you answered its question. Mostly it stays quiet. When it asks, its answers show in the corner as buttons, and it listens for your answer right after — a short sound says it took it (or that it stopped listening). An answer can do what it says: “Ja, erledigt” marks that todo done, with a note of what was asked. Everything it thought, said and heard is kept in “Mind's stream” below; delete a line there and it is forgotten."),
          heading("Switching the AI on or off"),
          text("It may use the AI once it is installed. To stop that, open “Mind: what it thinks” below and take the AI away; it then only shows where you are and what is due."),
        ],
      },
    },
    { id: "i2", parent: "i1", kind: "page", title: "Mind: what it thinks", icon: "⚡", flow: flow("think") },
    { id: "i4", parent: "i1", kind: "page", title: "Mind: your answers", icon: "↩", flow: flow("answer") },
    {
      id: "i3",
      parent: "i1",
      kind: "database",
      title: "Mind's stream",
      icon: "💭",
      schema: {
        titleName: "Line",
        properties: [
          { id: "text", name: "Text", type: "text" },
          select("kind", "Kind", ["thought", "speak", "ask", "respond", "heard", "look", "quiet", "open", "note"]),
          { id: "choices", name: "Choices", type: "text" },
          { id: "at", name: "At", type: "text" },
          { id: "page", name: "Page", type: "text" },
          { id: "day", name: "Day", type: "text" },
        ],
        views: [{ id: "table", name: "Everything it thought and did", type: "table", filter: { op: "and", rules: [] }, sorts: [], hidden: [] }],
      },
    },
  ],
  blocks: [
    {
      def: {
        name: "mind.now",
        title: "Mind: right now",
        description: "The sidebar: what you seem to be doing, a thought, quick steps (the flow mind.think), working through your todos with you (the Voice conversation) — drawn with the page you are at.",
        icon: "🧠",
        params: [{ name: "path", type: "text", required: true, help: "The address you are at" }],
        template: read("now"),
      },
    },
  ],
};

fs.writeFileSync(path.join(dir, "mind.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log(`mind.package.json: ${pkg.blocks.length} block`);
