#!/usr/bin/env node
// Writes voice.package.json from blocks/*.html (view language): `node plugins/voice-ext/build.mjs`, then raise the package's and the
// plugin's version so installed copies update.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const flow = (name) => JSON.parse(fs.readFileSync(path.join(dir, "flows", `${name}.json`), "utf8"));
const read = (name) => fs.readFileSync(path.join(dir, "blocks", `${name}.html`), "utf8").replace(/\r\n/g, "\n").trimEnd() + "\n";
const text = (t) => ({ type: "paragraph", content: [{ type: "text", text: t }] });
const heading = (t) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: t }] });
const select = (id, name, options) => ({ id, name, type: "select", options: options.map((o, i) => ({ id: `o${i}`, name: o, color: i ? "gray" : "indigo" })) });

const pkg = {
  format: 1,
  id: "voice-ext",
  version: "0.2.1",
  name: "Voice",
  description: "Talk to Zeff: 🎙 in the header — it opens pages, shows one beside you, points at and presses buttons for you.",
  icon: "🎙️",
  localize: true,
  items: [
    {
      id: "i1",
      kind: "page",
      title: "Voice",
      icon: "🎙️",
      content: {
        type: "doc",
        content: [
          heading("What is this?"),
          text("Click 🎙 in the header, then “Speak”, and say what to do: “open my todos”, “show me the ticket board beside me”, “press Approve”. Zeff writes out what you said on this machine (nothing leaves it), and does it on your screen — you see a cursor move to what it presses."),
          text("A button that sends or books something outside Zeff (Send, Book, Post …) is only pointed at: Zeff says what it will do and presses it only after you said yes."),
          heading("What you said today"),
          text("Each day is one conversation; they are kept in “Voice messages” below."),
        ],
      },
    },
    {
      id: "i2",
      parent: "i1",
      kind: "database",
      title: "Voice messages",
      icon: "🗨️",
      schema: {
        titleName: "Message",
        properties: [
          { id: "text", name: "Text", type: "text" },
          { id: "conversation", name: "Conversation", type: "text" },
          select("role", "Role", ["you", "assistant", "system"]),
          select("kind", "Kind", ["message", "widget", "embed"]),
          { id: "run", name: "Run", type: "number" },
          { id: "order", name: "Order", type: "number" },
          { id: "at", name: "At", type: "text" },
          { id: "shown", name: "Shown", type: "text" },
        ],
        views: [{ id: "table", name: "All messages", type: "table", filter: { op: "and", rules: [] }, sorts: [], hidden: ["shown"] }],
      },
    },
    { id: "i3", parent: "i1", kind: "page", title: "Voice: speaking up in cowork", icon: "⚡", flow: flow("nudge") },
  ],
  blocks: [
    {
      def: {
        name: "voice.panel",
        title: "Voice",
        description: "The 🎙 header item's panel: speak (written out on this machine), what was heard goes to the voice chat with the page you are at; its last answers.",
        icon: "🎙️",
        params: [{ name: "path", type: "text", required: true, help: "The address you are at" }],
        template: read("panel"),
      },
    },
  ],
};
fs.writeFileSync(path.join(dir, "voice.package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log("voice.package.json written");
