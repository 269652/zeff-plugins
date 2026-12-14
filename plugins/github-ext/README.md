# GitHub (github-ext)

What needs you on GitHub, as todos in Zeff: **pull requests waiting for your review**, **issues and pull requests assigned to you**,
**your pull requests whose checks fail** and **mentions to answer**. Each todo shows the pull request or issue (title, who, its first
lines, its state) and opens it on GitHub. It is ticked off by itself once the pull request is merged, you reviewed it, its checks pass
again or you answered, and taken away when it is no longer yours.

Your **project boards** can be mirrored too: each becomes a board in Zeff's Workspace, with GitHub's columns in GitHub's order. Drag a
card into another column and it is moved on GitHub. That is the only thing Zeff writes to GitHub: it never comments, approves or
merges. Built from Zeff's kit only: a package (a page and four flows), six lambdas and three stores.

## For you

**Setting it up**

Install the plugin and its package (*install and allow what it asks*), then open the page **GitHub** in the Workspace. Without a
token it is a short wizard:

1. **Create token on GitHub** opens GitHub's form for a classic token with the right permissions already ticked (`repo`,
   `read:org`, `project`): give it an expiry and press *Generate token*.
2. **Paste it here** and press **Connect**. Zeff keeps it sealed with the plugin's settings; the page never shows it again.
   The first sync runs at once.
3. **Pick your boards**: the boards of your account and of your organizations, each with its number of cards. **Mirror** makes it
   a Workspace board right away; **Stop** stops mirroring it (its Workspace board stays, no longer updated).

With a token the page is a dashboard: who you are signed in as, the four kinds of todos and how many there are, your mirrored
boards, and in its ⋯ menu *Choose boards*, *Replace token* and *Disconnect*. Both syncs also run every 10 minutes and are in the
Sync menu.

Other tokens work too: paste them on the page, or under *Menu → Plugins*, in the GitHub card's settings (**GitHub token**):

- For the todos only: a **fine-grained token** with read-only *Pull requests*, *Issues* and *Commit statuses* on the repositories
  you want. It can't read project boards.
- A classic token with `read:project` instead of `project` mirrors boards, but read only: a dragged card is not moved on GitHub.
- `gh auth token` from the GitHub CLI gives you one too.

Boards can also be named in the settings under **Project boards to mirror** (links such as
`https://github.com/users/<you>/projects/1` or `https://github.com/orgs/<org>/projects/3`); they are mirrored together with
the ones picked on the page.

**What becomes a todo**

| On GitHub | The todo | Ticked off when | Taken away when |
| --- | --- | --- | --- |
| Your review is requested on a pull request | *Review: <title> (owner/repo#12)* | it is merged, or you reviewed it | it is closed unmerged, or the request is taken back |
| An issue or pull request is assigned to you | *<title> (owner/repo#7)* | it is closed | you are unassigned |
| Your pull request's checks fail | *Fix the failing checks: <title> (owner/repo#20)* | the checks pass again, or it is merged | it is closed unmerged |
| Someone wrote `@you` in an open issue or pull request (in the last 30 days) | *Answer <who>: <title> (owner/repo#40)* | you commented after it | it is closed, or no longer mentions you |

Each thing is a todo once; a conversation is one todo while it waits for you, and a new mention after your answer is a new todo. A
mention's todo opens the comment. One you take away yourself stays away. A todo you made yourself is never touched.

**Project boards.** Every card of a board is a row of its own database (title, column, kind, state, `owner/repo#n`, assignees, link),
shown as a board by GitHub's *Status* and as a table; a card without a status is under *No value*. The database is locked: GitHub is
where the cards change. Dropping a card into another column asks GitHub to move it, then mirrors the board again. Cards GitHub hides
from your token (of repositories it can't read) are left out.

**When it can't read.** If GitHub doesn't answer for one of the lists, that list's todos stay as they are until it does. A refused
token (expired or revoked) shows a notice in Zeff's header that the token was refused; *Sign in* opens GitHub's token page. It goes
once a sync works again.

## How it is built

- `lambdas/github.pull`: four searches of GitHub's REST API (`review-requested:@me`, `assignee:@me`, `author:@me status:failure`,
  `mentions:@me`); for a mention, the conversation's comments of the last 30 days (who mentioned you last, and whether you answered);
  for what left a list since the last run one look at the issue (and, for a review, its reviews).
- `lambdas/github.boards`: each board picked on the page or named in the settings read with GitHub's GraphQL API (`projectV2`, its *Status* field and its items), returned as what
  `db.mirror` keeps: the database's setup (with `move`: the flow below), its rows and the column order.
- `lambdas/github.move`: one card moved (`updateProjectV2ItemFieldValue`) — the plugin's only write.
- `lambdas/github.account`: who the token signs in as and what it may do (its scopes: boards, moving cards), for the page.
- `lambdas/github.projects`: the boards the token can see, yours and your organizations' (GraphQL `projectsV2`), each with its
  number of cards and whether it is picked, for the page's picker.
- `lambdas/github.status`: what the page shows (whether a token and boards are set, what the last syncs saw). It asks GitHub nothing.
- The flow `github.sync`: the todos with `todos.add-by-ref` (each with what its card shows), settled with `todos.settle-by-ref`, the
  store `seen` kept, the notice with `login.notice`. It is granted just those three commands and its store, not `api`.
- The flow `github.sync-boards`: one `db.mirror` per board (`name: github-ext.projects`, `part`: the board, `columns`: GitHub's
  order) and the store `boards`.
- The flow `github.choose-board`: the picker's **Mirror** and **Stop** (`part`, `on`): it keeps the pick in the store `picked` and
  mirrors the boards at once, or forgets the pick and the board's row in `boards` (the Workspace database stays).
- The page saves the pasted token with the kit's `plugin.save-setting` (your click) and asks `plugin.settings-state` whether one
  is set; neither ever says a secret back.
- The flow `github.move-card`: what the board view runs when you drop a card (`key`, `column`); it moves the card with `github.move`
  and mirrors again.

The lambdas may reach only `api.github.com` and read only the `GITHUB_TOKEN` and `GITHUB_BOARDS` settings.

Tested against a GitHub kept in memory with made-up repositories and a made-up board (Zeff: `tests/github-ext.test.ts`).
