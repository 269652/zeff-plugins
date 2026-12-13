# Compliance (compliance)

The rules your organization asks you to follow, behind a 🛡️ in Zeff's header — each with its mark:

| Mark | Means |
| --- | --- |
| ✓ | Zeff checked it: kept |
| ✗ | Zeff checked it: not kept — what it saw stands under the rule |
| ○ | Zeff can't check it: press *Done* once you follow it (a course done, a policy read) |
| ☑ | You ticked it — the tick stays (*Undo* takes it back) |

Under a rule Zeff checks stands what it verified, each line with its own ✓ or ✗ (*All 55 AI tasks run on GitHub Copilot CLI*,
*AGENTS.md in my-repo: says it*). Where Zeff can put a rule that isn't kept right itself, a button beside it does (*Everything on GitHub Copilot CLI* moves every AI
task onto the approved AI) and checks it again.

A red dot on the shield while a rule isn't kept or waits for your tick; a probe checks the rules Zeff can check every six hours
and records a problem when one stops holding.

## Where the rules come from

**Gather from Confluence** (in the shield's popover, or on the Compliance page): the flow `compliance.gather` of its package
searches your Confluence for compliance pages (`confluence.search` — as you, with the token the Team setup's Jira & Confluence step
made; *Search words* changes what it looks for), the AI writes down the general rules (Settings → AI: *Compliance — gather*) with
the checks Zeff can make (`compliance.checks`), and `compliance.save` keeps them as this account's rules — *Update from Confluence*
does it again, your ticks stay with the rule ids. The plugin carries no rules of its own.

**Find what Zeff can check**: when Zeff has learned checks since the rules were written down (an update of Zeff), the rules it
can't check yet need not be gathered again — the flow `compliance.match` gives them and the checks Zeff has now to the AI (Settings →
AI: *Compliance — match*), and `compliance.attach` keeps what fits: from then on Zeff checks those rules itself. It runs every six hours by
itself and asks the AI only when there is something new to match (`compliance.rules` says `matched`); the panel shows the button
meanwhile. A rule only you can keep stays for your tick.

Without gathered rules, Zeff reads `compliance.yaml` in its folder (or the file `ZEFF_COMPLIANCE_FILE` names).

## compliance.yaml

```yaml
version: 1
company: Example Corp
updated: 2026-12-01
categories:
  ai: AI use
  training: Courses
checks:                                   # anchors, used by the rules below
  one-ai: &one-ai { do: ai.providers, with: { only: copilot }, is: ok }   # not kept: a button puts every AI task on Copilot
  no-credentials: &no-credentials { do: ai.guard, is: ok }
rules:
  - id: approved-ai-only
    category: ai
    title: Only the approved AI tool
    rule: Work content goes only to the AI tool the company approved.
    check: *one-ai                        # one check, or a list: each must hold
    sources: [{ title: AI policy, url: "https://intranet.example.com/ai" }]
  - id: no-credentials-to-ai
    category: ai
    title: No passwords or tokens in prompts
    check: *no-credentials
  - id: privacy-course
    category: training
    title: Privacy course done
    link: "https://learning.example.com/privacy"   # no check: ticked by you
```

A rule's `check` is what a plugin's probe is: an action a view may do by itself (`do`, `with`) and where its answer holds (`is`) —
so a rules file can read, never change anything. A check's answer may say how to put it right (`fix: { do, with, label }` — an
action a click may do) and what it looked at (`verified: [{ ok, text }]`); `compliance.fix` does it on your click. The kernel's
checks for it:

- `ai.providers` — which AI each of Zeff's AI tasks runs on (Settings → AI), the plugins' tasks too; `with: { only: copilot }` → `ok`
  only when all of them run there.
- `ai.guard` — whether every password, token and key Zeff keeps (Settings → Secrets, `.env`, the flows' secrets, the plugins' secret
  settings) is cut out of a prompt before it goes to an AI: `ok`, `credentials` (how many — never one of them), `tooShort` (under 6
  characters: too short to tell from ordinary words).
- `ai.reach` — whether an AI agent reaches GitLab, Jira or Confluence through Zeff (only those connected): agent routines, a board's
  agents, the AI workers that ran, an AI connected to Zeff's MCP that read them; `with: { systems: "gitlab, jira" }`.
- `ai.unattended` — whether code gets into a repository or a deployment without your click. An AI agent works in a worktree of its
  own and its work waits for you (push, merge request, merge are a click) — unless a flow pushes or merges by itself, or an AI
  worker may push by itself (Claude's bypass mode; Copilot's workers never may). Agents that start by themselves are listed
  (`starts`), not counted against it.
- `ai.instructions` — whether every AI agent is told a rule it has to keep while it works: Zeff's house rules for its workers (Work)
  and the AGENTS.md of each repository Zeff knows (what the agents read there, in your editor too); `with: { says: "Never hardcode or
  commit secrets …" }`. Not told: *Tell every AI agent* adds it where it's missing (AGENTS.md left for you to commit).
- `secrets.written` — whether a stored password, token or key is written out in Zeff's own code (flows, lambdas, blocks, views,
  plugins) — where, never which.

`compliance.rules` reads the rules and their marks (the block draws it), `compliance.tick` ticks a rule without a check,
`compliance.save` keeps rules written down (a check that isn't a view's read is left out), `compliance.checks` lists the checks.
