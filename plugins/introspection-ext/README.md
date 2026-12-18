# Self Improvement (introspection-ext)

Zeff improving itself, with you. It looks at how you use it and says what could be better: what you never open, what fails,
what makes you wait, what you click by hand day after day. And it builds what you need: say it, or pick a suggestion — Zeff
**pitches** what it would build, you **refine** it together, and Zeff's assistant builds it **on trial**. You try it, **steer** it
with what should be different, then **keep** it or **roll** the whole trial **back** with one click. Nothing in your Zeff is built
or changed without your click.

It is in the menu as **Self Improvement** (until 0.4 it was called Introspection; its id and its flows' names stay
`introspection…`). It is built from the kit: a package (a page, a database, an app view in the view language, ten flows) and a
function.
Everything in it can be changed like anything else you built yourself. What it proposes are the kit's proposals
(`proposal.put`, `proposal.sync`): they wait in the review queue like everything else Zeff proposes.

## What you get

- **Menu → Self Improvement** (also in the Workspace tree): the overview. How much you used Zeff in the last 7, 30 or 90 days, what you use most, what
  is there and never opened, where it hurts (what fails, what is slow, what you repeat by hand), at which hours you work,
  and the suggestions.
- **Routines and detours**: what the order of your steps shows — the same steps by hand day after day (a routine), going back
  and forth between two pages, something taken back right after you did it, something started again after it failed. Read
  from the trail of what Zeff notes (still names and numbers only: `trail.mjs`), shown on the page and handed to the suggestions.
- **Look for suggestions now** on that page, and by itself every Monday at 08:00.
- **What stands in the way**: every morning at 07:30 (and with each look for suggestions) it reads what is built
  (`kit.health`): flows that fail or wait for a permission, functions the assistant wrote that are still switched off,
  installed apps whose own checks fail. Each waits as a **repair** — on the page, in the review queue, and as a hint on
  its own page. What went away (the flow works again, the permission was granted) goes away by itself.
- **Take it on, later, dismiss**: on the page and in the review queue on *Today* alike. Taken on, a suggestion or a repair
  becomes a row under *Accepted — still to do*; *Pitch it …* (or *Have it repaired …*) opens it at once. *Later* puts it
  off for three days; a dismissed one is never suggested again.
- **A hint in place**: on a page that fails or waits, a small note in the corner that says so and links to the overview.
  Closed once, it stays closed.
- **Something you need?** at the top of the page: say in your words what you would like Zeff to do, or do better.
- **On trial**, at the top of the page: what is in your Zeff to try right now, until you keep it or roll it back.
- **Repairs — a benchmark from real use**: how the repairs of real problems went in the chosen period (by Zeff or started by
  you): red before, green after, kept, verified, came back, by kind of part. **Download the benchmark** saves it as JSON
  (Zeff's `rsi.report`: anonymous — kinds, classes of errors, counts and times, no names or texts) to publish it.

## Pitch, refine, try, steer — then keep or roll back

1. **Pitch it** — on a suggestion, a repair, or what you typed. The AI says what Zeff would build: what you see, what it
   keeps, what runs by itself, what it would ask to be allowed, what it leaves alone — and asks what is still open. It is
   given the kit as it is on this computer (`kit.catalog`: the actions flows can call, the permissions, the apps, Docker and
   the programs found), so it pitches only what can be built here. Nothing is built.
2. **Refine the pitch** — answer a question, add a wish, say what to leave out. What you said is kept with the suggestion; it
   pitches again. As often as you like.
3. **Try it** — the order for the assistant is shown word for word (*The order for the assistant*). You confirm, and Zeff's
   assistant builds it with the kit: pages, databases, views, flows. It takes a few minutes. The suggestion is then **on trial**:
   it shows what the assistant said, *Try it out* (a link to what it made), and the change card: every page, view, flow and
   function it made or changed, what it was and what it is. A flow it made can do nothing until you grant what it asks for on
   its page; a function it wrote is switched off until you switch it on.
4. **Steer it** — say what should be different. The assistant gets that, the order and what it said before, and changes what
   it built instead of building anew. What it changes joins the trial. As often as you like.
5. **Keep it** — the trial ends and the change stays. Or **Roll back** on the change card: it takes the whole trial back, the
   first build and every change steered into it, in one click. The pitch stays, so you can say what should be different and
   try again.

A trial waits as long as you like: its entry of the undo history is held (the history otherwise keeps only the last 40
actions, for 30 days) until you keep it or roll it back.

To keep what was built as a plugin (to hand on, or to install elsewhere): open it, then *⋯ → Save as plugin*.

*I'll do it myself* puts a suggestion under *Accepted — still to do*; it changes nothing.

Suggestions that 0.2 kept as rows are carried to the review queue the next time it looks for suggestions.

## What it reads

Only what Zeff [notes about its own use](https://github.com/269652/zeff/blob/master/docs/usage.md): names and counts —
which page, flow, function or tool, when, how long, whether it failed. Never what a page says and nothing you typed. With
the recording switched off (*Settings → What leaves this PC → What Zeff notes about its use*) there is nothing to look at,
and the overview says so — pitching what you ask for still works.

To put names to the numbers it reads the menu's pages (`apps.list`) and the **names** of Workspace pages (`pages.titles`) —
pages marked secret are left out. For the repairs it reads Zeff's own records of what is built (`kit.health`): which flows
failed and their last error, which wait for permissions, which functions are off, which apps' checks failed.

## What goes to the AI

- **Looking for suggestions**: one short brief per run, a line per finding — counts, names of pages, flows and functions.
- **A pitch**: the suggestion (or what you typed under *Something you need?*), what you wrote to refine it, the same brief
  of names and counts, and the kit as it is on this computer, so that it builds on what is there. A repair's last error is
  part of what it is about.
- **A try**: the order shown under *The order for the assistant*, to Zeff's assistant — who then reads and changes your
  Workspace with its tools, as it does when you ask it in the sidebar.
- **Steering**: what you wrote under *Steer it*, the order and what the assistant said when it built it, to the assistant.

A row's own title is never in the brief ("a row of “Contacts”"), and what your data boundaries hold back stays out as with
every prompt. You see each prompt under *What went to the AI*. The AI tasks are the rows "Self Improvement: suggestions" and
"Self Improvement: pitch" in *Settings → AI*; trying and steering are the Workspace assistant's.

## What it asks for

| | |
| --- | --- |
| The function `introspection.overview` | reads `usage_days` and `usage_events`, `apps.list`, `pages.titles`, and its own suggestions |
| The flow `introspection.suggest` | an AI step, proposing (`proposals`), writing to its own database, leaving hints on pages |
| The flow `introspection.check` | proposing (`proposals`) — it reads what is built with `kit.health` |
| The flow `introspection.decide` | deciding its own proposals (`proposals`) — the page's buttons |
| The flows `introspection.adopt` and `introspection.drop` | writing to its own database — what accepting and dismissing do |
| The flow `introspection.waiting` | nothing: it reads its own open proposals for the page |
| The flows `introspection.pitch` and `introspection.wish` | an AI step, writing to its own database |
| The flow `introspection.build` | handing a request to the assistant (`assistant`), the AI, writing to its own database — trying and steering |
| The flow `introspection.keep` | nothing: `assistant.keep` lets the trial's undo entry go — what *Keep it* does (the page marks the suggestion done) |

`assistant` is the one to look at: with it the build flow may give the assistant an order, and the assistant makes and
changes pages, views and flows. It runs only from *Try it* (with the order you were shown) and *Steer* (with what you
wrote). Take the permission away on the flow's page (*Try a suggestion*) and Self Improvement still pitches, but builds
nothing.

## The parts

| | |
| --- | --- |
| `introspection.package.json` | The page, the database "Ideas" with the app view "Overview", the ten flows |
| `lambdas/introspection.overview` | The analysis (`digest.mjs`: pure, the thresholds are in `LIMITS` at its top) |
| `i18n/de.json`, `i18n/es.json` | Its page in German and Spanish |

The thresholds: something *fails* at 2 failures and a fifth of its runs; is *slow* above 1.5 s on average over 5 runs; is
*repeated by hand* at 5 clicks a day on 3 days. A flow needs a repair at 2 failed runs and a fifth of its runs in 14 days
(the `days` of *Look for what stands in the way*).
