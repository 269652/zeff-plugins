# Trello (trello-ext)

Your **Trello boards** as boards in Zeff's Workspace, with Trello's lists in Trello's order. Each card is a row with its labels,
members, due date, description (its page) and a link to it. Drag a card into another list and it is moved on Trello. That is the
only thing Zeff writes to Trello. Built from Zeff's kit only: a package (a page and two flows), three lambdas and one store. Nothing
in Zeff's kernel knows Trello.

## For you

**Setting it up**

1. On [trello.com/power-ups/admin](https://trello.com/power-ups/admin): make a Power-Up (any name, it is only for Zeff), then under
   *API key* generate a new key. Next to the key, the link *Token* makes a token: allow it to read and write. (With read only, the
   boards are mirrored but a drag can't move a card.)
2. In Zeff: *Menu → Plugins → Trello → ⚙️ Settings*: paste the **Trello API key** and the **Trello token**, and the links of the
   boards under **Boards to mirror** (`https://trello.com/b/AbCd1234/my-board`, separated by commas or lines). Install its package
   (*install and allow what it asks*): the page **Trello** with its flows below it.
3. Press **Mirror the boards now** on the page, or wait: it runs every 10 minutes and is in the Sync menu.

**What you get.** Per board a database, shown as a board by its lists and as a table: the card's title, list, labels (one without a
name by its colour), members, due date, whether the due date is done, and the link. The open cards of the open lists, as on Trello;
archived ones are left out. The database is locked: Trello is where the cards change. Dropping a card into another list asks Trello
to move it (into the first open list of that name), then mirrors the board again. A list added, renamed or archived on Trello
follows on the next sync.

**When it can't read.** If a board can't be read, the others go on and that one stays as it was. A refused token shows a notice in
Zeff's header that the token was refused; *Sign in* opens the Power-Ups page where a new one is made. It goes once a sync works again.

## How it is built

- `lambdas/trello.boards`: each named board read with Trello's REST API (the board by its link, then its open lists, its members and
  its open cards), returned as what `db.mirror` keeps: the database's setup (with `move`: the flow below), its rows and the list order.
- `lambdas/trello.move`: one card moved (`PUT /1/cards/{id}` with the list's id) — the plugin's only write; only a card of that board.
- `lambdas/trello.status`: what the page shows. It asks Trello nothing.
- The flow `trello.sync-boards`: one `db.mirror` per board (`name: trello-ext.cards`, `part`: the board's short link, `columns`:
  Trello's order), the store `boards`, the notice with `login.notice` (`how: token`).
- The flow `trello.move-card`: what the board view runs when you drop a card (`key`, `column`); it moves the card with `trello.move`
  and mirrors again.

The lambdas may reach only `api.trello.com` and read only the `TRELLO_KEY`, `TRELLO_TOKEN` and `TRELLO_BOARDS` settings. The key and
token go in the `Authorization` header, never in an address.

Tested against a Trello kept in memory with made-up boards (Zeff: `tests/trello-ext.test.ts`).
