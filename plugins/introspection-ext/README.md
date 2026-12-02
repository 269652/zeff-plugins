# Introspection (introspection-ext)

Zeff looks at how you use it and says what could be better: what you never open, what fails, what makes you wait, what you
click by hand day after day. It only ever **suggests** — nothing in your Zeff changes without your click.

It is built from the kit: a package (a page, a database, an app view in the view language, two flows) and two functions.
Everything in it can be changed like anything else you built yourself.

## What you get

- **Workspace → Introspection**: the overview. How much you used Zeff in the last 7, 30 or 90 days, what you use most, what
  is there and never opened, where it hurts (what fails, what is slow, what you repeat by hand), at which hours you work,
  and the suggestions, each with *Accept* and *Dismiss*.
- **Look for suggestions now** on that page, and by itself every Monday at 08:00.
- **On the start page** (*Today*): the new suggestions wait in the review queue — accept, later, dismiss.
- **A hint in place**: on a page that fails or waits, a small note in the corner that says so and links to the overview.
  Closed once, it stays closed.

*Accept* marks a suggestion as wanted — it changes nothing yet.

## What it reads

Only what Zeff [notes about its own use](https://github.com/269652/zeff/blob/master/docs/usage.md): names and counts —
which page, flow, function or tool, when, how long, whether it failed. Never what a page says and nothing you typed. With
the recording switched off (*Settings → What leaves this PC → What Zeff notes about its use*) there is nothing to look at,
and the overview says so.

To put names to the numbers it reads the menu's pages (`apps.list`) and the **names** of Workspace pages (`pages.titles`) —
pages marked secret are left out.

## What goes to the AI

One short brief per run, a line per finding: counts, names of pages, flows and functions. A row's own title is never in it
("a row of “Contacts”"), and what your data boundaries hold back stays out as with every prompt. You see each brief under
*What went to the AI*. The AI task is the row "Introspection: suggestions" in *Settings → AI*.

## What it asks for

| | |
| --- | --- |
| The function `introspection.overview` | reads `usage_days` and `usage_events`, `apps.list`, `pages.titles`, and its own suggestions |
| The flow `introspection.suggest` | an AI step, writing to its own database, leaving hints on pages |
| The flow `introspection.review-act` | setting a suggestion's status |

## The parts

| | |
| --- | --- |
| `introspection.package.json` | The page, the database "Introspection" with the app view "Overview", the two flows |
| `lambdas/introspection.overview` | The analysis (`digest.mjs`: pure, the thresholds are in `LIMITS` at its top) |
| `lambdas/introspection.review` | The new suggestions as the review queue shows them |

The thresholds: something *fails* at 2 failures and a fifth of its runs; is *slow* above 1.5 s on average over 5 runs; is
*repeated by hand* at 5 clicks a day on 3 days.
