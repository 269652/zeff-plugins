# Chat

Talk to Zeff like in ChatGPT — and when you need to *do* something, it builds the right little app for it right in the conversation:
a form that fills a table, a habit tracker, a gallery, a calculator. **★ Keep as app** makes any of them a page of its own (under
*Chat → Apps*).

- **Built of the kit.** A package (*Chats*, *Chat messages*, *Apps*) with an app view, and a plugin chat (`contributes.chats`, the
  assistant's rules in `assistant.md`). Nothing of it is Zeff's own code.
- **The conversation is a database you can edit** (`conversation`): one row per message. What the assistant built is a message of its
  own (`conversation.shown`: kind `widget`, its whole content in *Shown*), drawn where it was said with `<embed>`.
- **What it may do.** Answer, search the web and your Zeff, and build: widgets (they ask you before they write anything), databases for
  what you enter, lambdas and plugins (switched off until you switch them on). It never writes to the outside by itself.
- **The view** is `src/chat.html`, the app view of *Chats* in `chat.package.json` (kept in step by hand).
- **Home.** With no chat open: start one, your recent chats, and the slot `chat.home` — other plugins offer cards there (`slotItems`).
