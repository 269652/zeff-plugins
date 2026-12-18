# TYPO3 MCP

An MCP server every code agent gets (`ext-typo3-mcp-typo3`): the tools `typo3_status`, `typo3_find_pages` (several titles at once),
`typo3_page_info` (many uids at once: there or not, kind, title, path), `typo3_tree` (a subtree at once), `typo3_children`,
`typo3_content`, `typo3_record` (only some fields, if asked), `typo3_write`, `typo3_set_pages_hidden` (several pages shown or hidden in one save), `typo3_hide_page`, `typo3_delete`, `typo3_clear_cache`.

They work in a step on a test system whose environment has a TYPO3 backend sign-in: Zeff signs the QA browser in
(`ZEFF_BROWSER_CDP`, the backend at `ZEFF_CMS_URL`), and `typo3-data.cjs` drives it with Playwright, saving through TYPO3's
DataHandler as that editor. One helper process serves every call (`typo3-data.cjs serve`): connected and the backend loaded
once, not per call — a lost tab or connection is made again once. Anywhere else a tool says what is missing.

With the Browser MCP on too, the agent sets things up in the backend through the browser and uses these tools only to look things
up (see `worker-rules.md`).

Use: on the agents board, a step of the stage after review (Testing), after the deploy to the test system, e.g.
"Make the pages on Test" — its instruction says which pages (the instruction from the chat is in the ticket's context).

Needs `exec` (it starts `node ./server.mjs`) and a Zeff that gives plugin programs `ZEFF_NODE_MODULES` (for `playwright-core`).
