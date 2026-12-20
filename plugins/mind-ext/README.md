# Mind

🧠 in the header: what you seem to be doing right now, one thought that helps and a few quick steps. It's not a chat. It's one
current state that is replaced as you work. With a thought the button shows 💡, and a red dot means something is overdue.

- **What it reads:**
  - the page you are at, and the pages you usually go to next (`trail.next`);
  - what is due today and what agents ask you (`todos.today`).

  It reads titles, never page content.
- **Who thinks:** the AI task `mind-ext.think` (`small`: Haiku when Settings → AI names none; `idempotent`, and the prompt names the
  page and the quarter hour, so it asks at most once per page per 15 minutes). Every prompt is listed in Settings → AI.
- **What it may do:** nothing by itself. Its quick steps are only addresses it was given (the flow drops any other); they are links
  you click.
- **Without the AI:** where you are, what is due, the trail's usual next pages.
- **Built of the kit:**
  - a header item with a `status` flow (`mind.think`, asked with the page you are at when it changes) and a popover block (`mind.now`,
    `blocks/now.html`);
  - the flow (`flows/think.json`), built into `mind.package.json` by `build.mjs`.
