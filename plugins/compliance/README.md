# Compliance (compliance)

The rules your organization asks you to follow, behind a 🛡️ in Zeff's header — each with its mark:

| Mark | Means |
| --- | --- |
| ✓ | Zeff checked it: kept |
| ✗ | Zeff checked it: not kept — what it saw stands under the rule |
| ○ | Zeff can't check it: press *Done* once you follow it (a course done, a policy read) |
| ☑ | You ticked it — the tick stays (*Undo* takes it back) |

A red dot on the shield while a rule isn't kept or waits for your tick. The plugin carries no rules of its own: Zeff reads them from
`compliance.yaml` in its folder (or the file `ZEFF_COMPLIANCE_FILE` names). Without one there is no shield.

## compliance.yaml

```yaml
version: 1
company: Example Corp
updated: 2026-12-01
categories:
  ai: AI use
  training: Courses
checks:                                   # anchors, used by the rules below
  one-ai: &one-ai { do: ai.providers, with: { only: copilot }, is: ok }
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
so a rules file can read, never change anything. Two the kernel has for it:

- `ai.providers` — which AI each of Zeff's AI tasks runs on (Settings → AI), the plugins' tasks too; `with: { only: copilot }` → `ok`
  only when all of them run there.
- `ai.guard` — whether every password, token and key Zeff keeps (Settings → Secrets, `.env`, the flows' secrets, the plugins' secret
  settings) is cut out of a prompt before it goes to an AI: `ok`, `credentials` (how many — never one of them), `tooShort` (under 6
  characters: too short to tell from ordinary words).

`compliance.rules` reads the rules and their marks (the block draws it), `compliance.tick` ticks a rule without a check.
