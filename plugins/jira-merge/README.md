# Jira merge

Several Jira tickets as one, for work that is done in one pass (four migration tickets one agent can do together).

1. Tick the tickets on a Jira board in the Workspace.
2. Click **🧩 Merge into one ticket** in the bar over them.
3. The dialog proposes the collective ticket: its title (the words the tickets' titles begin with), its description (the list of the
   tickets, under your own words), its project (the one most of them are in) and its type. Change what you like.
4. **Create the collective ticket** makes it in Jira, with one sub-task per ticket, each linked to its original ticket. Nothing in Jira
   changes before that click; the original tickets stay as they are.

The new ticket's card (hover its key) sends it to the agents board.

It is a feature of the board, not an app: the flow behind the dialog's button sits in the Workspace under **System → Jira merge**
(package `place: "system"`); an installed copy at the top level moves there with the update to 1.0.1.

What it is made of: a row action (`contributes.rowActions`, on the databases Jira's sync keeps), the block `jira-merge.merge` (the
dialog), the lambda `jira-merge.proposal` (reads the rows ticked, proposes) and the flow `jira-merge.merge` (the kernel's `jira.create`:
the collective ticket, then the sub-tasks with `parent`). `node build.mjs` writes the package from `blocks/` and the flow.
