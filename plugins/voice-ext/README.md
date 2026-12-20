# Voice

Talk to Zeff instead of clicking. 🎙 in the header → **Speak** → say what to do. It is written out on this machine (faster-whisper via
`/api/speech`, nothing leaves it) and goes to the plugin's chat, which does it on your screen with the screen tools: opens a page
(`screen_go`), shows one in a panel beside you (`screen_spotlight`), reads what is on screen, and moves a ghost cursor to a button to
point at it or press it. A button that sends or books something outside Zeff is only pointed at until you say yes.

Kit only: a header item (`voice.panel`, `blocks/panel.html` — the view language's `<voice>`, `<on action="say">`, `<chat>`), a chat
with `only` the screen and reading tools (`voice.md`), its conversation in the database “Voice messages”, German texts.
Build: `node plugins/voice-ext/build.mjs` writes `voice.package.json`.
