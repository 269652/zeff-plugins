# Team setup (team-setup)

A team's guided setup, in Zeff's setup assistant: what a new colleague does once so the team works with the agents. A setup
template names the steps it wants in its `guide` (a team's template can name all five); the card in Today explains the agents
board until *Got it*. Afterwards its probes keep checking that what the setup made still works (see below).

| Step (`guide` id) | What it does | Done when |
| --- | --- | --- |
| **Jira & Confluence** (`jira-connect`) | Their addresses (this account's, else `.env`'s, else `.env.example`'s example to change); no `.env` yet: one made from `.env.example`. Then *Open Jira* in the automation Chrome — Zeff watches for your sign-in there for three minutes (✓ *Signed in to Jira as …*) — and *I'm signed in — make the tokens*: personal access tokens made there, for Zeff and the agents' Jira MCP (Jira Server / Data Center). | Jira is connected |
| **Jira boards** (`jira-boards`) | Your team's boards found by name, ticked, followed: their tickets come in with each sync, each board a database in the Workspace. | A board is followed |
| **GitLab projects** (`gitlab-projects`) | GitLab's address (`GITLAB_URL` from `.env` is used as it is), the sign-in checked as soon as the step opens (a single sign-on from the step before often counts) and again for three minutes after *Open GitLab to sign in*; then your projects ticked, each with its Jira board, cloned next to Zeff and added to Repos. | A GitLab project is in Repos |
| **Agents' MCP** (`mcp-connect`) | What the agents read besides the ticket. Figma: *Add Figma* puts Figma's MCP server into every worker program (Claude Code, Copilot CLI) at user scope, *Sign in to Figma* opens its sign-in, *Check* connects. Jira: Zeff gives the agents its own Jira MCP (`zeff-jira`, started with `uvx` and the token from the Jira step) on each run it sends — the step shows whether the token, `uv` and Zeff's Jira connection are there. | Figma and `zeff-jira` connect |
| **Agents board** (`agents-board`) | The agents board (made as soon as the template is taken) and how a ticket gets there. | The board is there |

## Probes: checked again and again

What the setup made can break later — a token expires, a board is renamed, a folder moves. Its `probes` (zeff-plugin.json →
`contributes.probes`) are checks Zeff's clock runs every few minutes; one that fails records a problem on the Problems page, with
the fix below, and the AI repair can take it on.

| Probe | Checks | Every |
| --- | --- | --- |
| `jira-connected` | Jira answers with Zeff's token (`jira.health` → `ok`, or Jira isn't set up) | 60 min |
| `jira-boards` | The followed boards are still in Jira (`boardsOk`) | 120 min |
| `board-databases` | Each followed board has its database in the Workspace (`databasesOk`) | 60 min |
| `gitlab-signed-in` | Zeff reaches GitLab (`gitlab.health` → `signedInOk`, or GitLab isn't set up) | 60 min |
| `repos-there` | The cloned projects are where Repos says (`reposOk`) | 60 min |
| `agents-board` | The agents board is there (`workspace.agents-board` → not `gone`) | 60 min |
| `jira-sync` | Jira's sync keeps up (`sync.step` with `key: jira` → not `late`) | 30 min |

## How it is built

Kit only — a package, nothing of its own on the server:

- `blocks/*.html` — the steps and the card, in the view language. `node build.mjs` writes them into `team-setup.package.json`
  (raise its version and the plugin's so installed copies update).
- `zeff-plugin.json` — `setupSteps` (each a block, when it is done, what it starts, where it leads on), `todayCards` (a block,
  while it is shown) and `probes` (a check, how often, the fix).
- What the buttons do are kernel actions a view may do (`jira.connection`, `jira.signin`, `jira.save-addresses`,
  `jira.make-tokens`, `jira.boards`, `jira.follow-boards`, `gitlab.setup`, `gitlab.signin`, `gitlab.save-address`,
  `gitlab.projects`, `gitlab.clone`, `gitlab.cloning`, `chrome.open`, `env.addresses`, `env.create`, `workspace.agents-board`,
  `workspace.make-agents-board`, `workspace.agents-board-seen`, `mcp.servers`, `mcp.add`, `mcp.signin`, `mcp.check`); the probes
  read `jira.health`, `gitlab.health`, `sync.step` and `workspace.agents-board`. Tokens never reach the page.
- `i18n/de.json`, `i18n/es.json` — German and Spanish.

Every block can be changed in Zeff like any block of your own (Workspace → Blocks) — by you or Zeff's assistant, without a new
version of Zeff.
