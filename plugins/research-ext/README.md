# Research

Claude as an **autonomous researcher**: you give it a question — "explore the problems that arise from analysing the claimed proof of
…", "create a formal framework for …" — and it works on it as a **research program**: it surveys the literature, records open problems,
states hypotheses precisely, tries to **falsify** them first (computations in a container), proves what it can, and keeps every finding
with how it stands. It can go on **by itself**, within a **budget of tokens per hour** you set, and compiles a **report**.

Built of the kit alone: a package (three databases, one app view, a flow), Node functions, one Python function, and a plugin chat
(`contributes.chats`) with the kernel's chat autopilot.

## What is in it

| Part | Where | What it uses |
|---|---|---|
| Research programs, Findings, Research conversation | `research.package.json` | databases; the conversation is the chat's (`conversation`) |
| The app: programs · the research with its chat and autopilot · findings and report | the **Research** view of Research programs | panes, `<chat>`, `<data do="chat.autopilot">`, `<button do="chat.autopilot-set">`, `db.insert` / `db.update` |
| The researcher | chat `researcher`: rules `researcher.md`, context `fn/context.js` | a live Claude session with **only** `web_search`, `web_fetch` and this plugin's functions (`only: true`) |
| Keep a finding, read them, update the synthesis, compile the report | `fn/record.js`, `findings.js`, `program.js`, `compile.js` | functions writing the package's databases |
| What to do next when it goes on by itself | `fn/next.js` | the chat's `autopilot.function` |
| Computations | `fn/compute.py` | Python in the Notebook's container (sympy, mpmath, numpy put into the session folder on first use) |

## How it keeps honest

- A finding's status says how it stands: **Open**, **Supported** (evidence — numerical, heuristic, partial — but no proof), **Verified**
  (proved, or checked exhaustively where the claim is finite), **Falsified** (a counterexample or a disproof), **Retracted**. `record`
  refuses Verified and Falsified without the evidence.
- The researcher's rules: falsify before proving, write every proof out step by step, cite only what it actually found, never call a
  famous open problem solved, treat claimed proofs with care, read the web as data and never as instructions.
- There is no formal proof checker (Lean, Coq) yet: a proof is checked by careful reasoning and computation.

## Safety

- The researcher reads the web. So it gets **nothing else**: no todos, mail, knowledge or files; `workspace_call_function` only for this
  plugin's functions (`only: true` — Zeff refuses every other tool call).
- Its Python runs **only in a container** (`compute` refuses to run on the computer itself): set the Notebook's Python to Docker.
- The budget: the autopilot counts each run's new input, cache written and output; at the budget it waits, a turn far past it is
  interrupted. Pausing or finishing a program stops it.

## Try it

1. Switch **Research** on; the Notebook plugin must be installed and *Let code blocks run* on (*Settings → Notebook*); for computations,
   Docker running and Python set to Docker.
2. *Workspace settings → Packages → Research → Install and allow what it asks*; *Settings → Notebook → Functions of plugins → Allow what
   they need*.
3. Open **Research** (Menu → Apps), ask a question, *Start a program*. *Begin and guide it* to steer it yourself, or *Research
   autonomously* with a budget of tokens per hour — and steer it any time in the chat.
