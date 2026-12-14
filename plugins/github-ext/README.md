# GitHub (github-ext)

What needs you on GitHub, as todos in Zeff: **pull requests waiting for your review**, **issues and pull requests assigned to you**,
and **your pull requests whose checks fail**. Each todo shows the pull request or issue (title, who, its first lines, its state) and
opens it on GitHub. It is ticked off by itself once the pull request is merged, you reviewed it or its checks pass again, and taken
away when it is no longer yours. Zeff only reads GitHub: it never comments, approves or merges. Built from Zeff's kit only: a package
(a page and a flow), two lambdas and one store.

## For you

**Setting it up**

1. On github.com: *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*.
   Repository access: the repositories you want in Zeff. Permissions, all **read-only**: *Pull requests*, *Issues*, *Commit statuses*.
   (With the GitHub CLI, `gh auth token` gives you one too.)
2. In Zeff: *Menu → Plugins → GitHub → ⚙️ Settings*: paste it as **GitHub token**. Install its package (*install and allow what it
   asks*): the page **GitHub** with the flow **Sync GitHub** below it.
3. Press **Sync now** on the page, or wait: it runs every 10 minutes and is listed in the Sync menu.

**What becomes a todo**

| On GitHub | The todo | Ticked off when | Taken away when |
| --- | --- | --- | --- |
| Your review is requested on a pull request | *Review: <title> (owner/repo#12)* | it is merged, or you reviewed it | it is closed unmerged, or the request is taken back |
| An issue or pull request is assigned to you | *<title> (owner/repo#7)* | it is closed | you are unassigned |
| Your pull request's checks fail | *Fix the failing checks: <title> (owner/repo#20)* | the checks pass again, or it is merged | it is closed unmerged |

Each thing is a todo once. One you take away yourself stays away. A todo you made yourself is never touched.

**When it can't read.** If GitHub doesn't answer for one of the lists, that list's todos stay as they are until it does. A refused
token (expired or revoked) shows a sign-in notice in Zeff's header that opens GitHub's token page; it goes once a sync works again.

## How it is built

- `lambdas/github.pull`: three searches of GitHub's REST API (`review-requested:@me`, `assignee:@me`, `author:@me status:failure`), and
  for what left a list since the last run one look at the issue (and, for a review, its reviews). It may reach only `api.github.com`
  and read only the `GITHUB_TOKEN` setting.
- `lambdas/github.status`: what the page shows (whether a token is set, what the last sync saw). It asks GitHub nothing.
- The flow `github.sync`: the todos with `todos.add-by-ref` (each with what its card shows), settled with `todos.settle-by-ref`, the
  store `seen` kept, the sign-in notice with `login.notice`. It is granted just those three commands and its store, not `api`.

Tested against a GitHub kept in memory with made-up repositories (Zeff: `tests/github-ext.test.ts`).
