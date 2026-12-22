# Quick steps

A thin strip under Zeff's header, on every page: where you usually go next from the page you are at, and — when you sit down again —
where you stopped (↩). × hides it for a day.

- **Read from what you did, nothing else.** The view action `trail.next` reads the pages you opened (their addresses and times, kept in
  Zeff) and weighs the recent ones and those at this time of day more. A step needs to have happened twice. This part asks no AI.
- **A small model, when there is an AI.** The flow `proactive.ideas` gives the AI task `proactive-ext.anticipate` (Settings → AI: a
  small or local model is enough) the page you are at, the hour and the candidates from `trail.next`; it picks at most 3 and names
  them. Only listed addresses are kept — it can't make one up and has no tools. The task is idempotent and the prompt names the
  hour: one question per page and hour at most. Without an AI, or when it fails, the bar shows `trail.next`'s steps.
- **Built of the kit.** The manifest slot `bars` draws the block `proactive.bar` (in `proactive.package.json`, written from
  `blocks/bar.html` and `flows/ideas.json` by `build.mjs`) with the param `path`. The page *Quick steps* explains it.
- **It learns from what you take.** Each step it shows is noted (the database *Quick steps shown*) and counts as taken when you open its
  page within ten minutes. One shown four times and never taken is left out; what you did take is named to the model; when you take
  hardly anything (fewer than 1 in 25), the strip gets quiet: Mind's thought and at most one step.
- **Mind's thought in front.** With Mind installed, its newest thought (from *Mind's stream*, at most half an hour old) leads the strip, softly.
