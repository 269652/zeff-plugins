# Introspection (introspection-ext)

Zeff looks at how you use it and says what could be better: what you never open, what fails, what makes you wait, what you
click by hand day after day. And it builds what you need: say it, or pick a suggestion — Zeff **pitches** what it would build,
you **refine** it together, and Zeff's assistant **builds** it. Nothing in your Zeff is built or changed without your click, and
what a build changed is shown and taken back with one more.

It is built from the kit: a package (a page, a database, an app view in the view language, five flows) and two functions.
Everything in it can be changed like anything else you built yourself.

## What you get

- **Workspace → Introspection**: the overview. How much you used Zeff in the last 7, 30 or 90 days, what you use most, what
  is there and never opened, where it hurts (what fails, what is slow, what you repeat by hand), at which hours you work,
  and the suggestions.
- **Look for suggestions now** on that page, and by itself every Monday at 08:00.
- **On the start page** (*Today*): the new suggestions wait in the review queue — accept, later, dismiss.
- **A hint in place**: on a page that fails or waits, a small note in the corner that says so and links to the overview.
  Closed once, it stays closed.
- **Something you need?** at the top of the page: say in your words what you would like Zeff to do for you.

## Pitch, refine, build

1. **Pitch it** — on a suggestion, or on what you typed. The AI says what Zeff would build: what you see, what it keeps,
   what runs by itself, what it would ask to be allowed, what it leaves alone — and asks what is still open. Nothing is built.
2. **Refine the pitch** — answer a question, add a wish, say what to leave out. What you said is kept with the suggestion; it
   pitches again. As often as you like.
3. **Build it** — the order for the assistant is shown word for word (*The order for the assistant*). You confirm, and Zeff's
   assistant builds it with the kit: pages, databases, views, flows. It takes a few minutes.
4. **What changed** — the suggestion shows what the assistant said, a link to what it made, and the change card: every page,
   view, flow and function it made or changed, what it was and what it is. A flow it made can do nothing until you grant
   what it asks for on its page; a function it wrote is switched off until you switch it on. **Undo all of it** takes the
   whole build back — the pitch stays, so you can say what should be different and build again.

To keep what was built as a plugin (to hand on, or to install elsewhere): open it, then *⋯ → Save as plugin*.

*I'll do it myself* puts a suggestion under *Accepted — still to do*; it changes nothing.

## What it reads

Only what Zeff [notes about its own use](https://github.com/269652/zeff/blob/master/docs/usage.md): names and counts —
which page, flow, function or tool, when, how long, whether it failed. Never what a page says and nothing you typed. With
the recording switched off (*Settings → What leaves this PC → What Zeff notes about its use*) there is nothing to look at,
and the overview says so — pitching what you ask for still works.

To put names to the numbers it reads the menu's pages (`apps.list`) and the **names** of Workspace pages (`pages.titles`) —
pages marked secret are left out.

## What goes to the AI

- **Looking for suggestions**: one short brief per run, a line per finding — counts, names of pages, flows and functions.
- **A pitch**: the suggestion (or what you typed under *Something you need?*), what you wrote to refine it, and the same brief
  of names and counts, so that it builds on what is there.
- **A build**: the order shown under *The order for the assistant*, to Zeff's assistant — who then reads and changes your
  Workspace with its tools, as it does when you ask it in the sidebar.

A row's own title is never in the brief ("a row of “Contacts”"), and what your data boundaries hold back stays out as with
every prompt. You see each prompt under *What went to the AI*. The AI tasks are the rows "Introspection: suggestions" and
"Introspection: pitch" in *Settings → AI*; the build is the Workspace assistant's.

## What it asks for

| | |
| --- | --- |
| The function `introspection.overview` | reads `usage_days` and `usage_events`, `apps.list`, `pages.titles`, and its own suggestions |
| The flow `introspection.suggest` | an AI step, writing to its own database, leaving hints on pages |
| The flow `introspection.review-act` | setting a suggestion's status |
| The flows `introspection.pitch` and `introspection.wish` | an AI step, writing to its own database |
| The flow `introspection.build` | handing a request to the assistant (`assistant`), the AI, writing to its own database |

`assistant` is the one to look at: with it the build flow may give the assistant an order, and the assistant makes and
changes pages, views and flows. It runs only from *Build it*, with the order you were shown. Take the permission away on
the flow's page (*Build a suggestion*) and Introspection still pitches, but builds nothing.

## The parts

| | |
| --- | --- |
| `introspection.package.json` | The page, the database "Introspection" with the app view "Overview", the five flows |
| `lambdas/introspection.overview` | The analysis (`digest.mjs`: pure, the thresholds are in `LIMITS` at its top) |
| `lambdas/introspection.review` | The new suggestions as the review queue shows them |
| `i18n/de.json`, `i18n/es.json` | Its page in German and Spanish |

The thresholds: something *fails* at 2 failures and a fifth of its runs; is *slow* above 1.5 s on average over 5 runs; is
*repeated by hand* at 5 clicks a day on 3 days.
