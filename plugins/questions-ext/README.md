# Questions (questions-ext)

Questions about numbers and dates answered from your own data in Zeff: "How much did I spend on craftsmen in 2026?", "When did I last
talk to Anna?", "Which tickets cost me the most time?".

- It fills the kernel's service `data.ask`: the knowledge chat asks it first (a question about text still goes to the knowledge), and
  agents ask it through the MCP tool `ask_structured`.
- The lambda `questions.ask` plans up to three queries over Zeff's data views (`data.views`: time entries, bank transactions,
  calendar, todos, messages, the timeline, Workspace databases), has Zeff check and run them (`data.query`, held to the data's
  sensitivity labels) and phrases the answer from the numbers, citing the rows.
- Its two prompts are files of this plugin (`prompts/`) and pages of System → Prompts → Knowledge, where you change them.
- Its AI task is the row "Structured questions" of this plugin in Settings → AI.
