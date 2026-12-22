# Sprint

The running sprint of your Jira scrum boards at a glance, beside the ticket board.

- **Sprint page** (`/workspace/sprint`, Apps → Sprint): the days and workdays left, how much is done, what waits in testing or
  acceptance to be wrapped up, what is in progress, what is not started, what is still on you, and the burndown against the ideal line.
  More than one scrum board or sprint: a dropdown each.
- **Today card**: the sprint in a few lines — days left, how it stands, the tickets still on you.

It reads what Zeff's Jira sync keeps (the tickets, the boards, which ticket is in which sprint, when each sprint runs) through the
lambda `scrum.sprint` — nothing to set up. Where a ticket stands goes by its status: Jira's "done" category is done; a status that
says testing, QA, acceptance (Abnahme), review or approval is "to wrap up"; in progress is in progress; the rest is not started.
The burndown counts tickets (not story points): open at the end of each day, by when each was resolved.

Build the package after changing a block: `node plugins/scrum-ext/build.mjs`, then raise the versions.
