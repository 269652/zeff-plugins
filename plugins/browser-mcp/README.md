# Browser MCP

An MCP server every code agent gets (`ext-browser-mcp-browser`): the tools `browser_open`, `browser_text`, `browser_find`,
`browser_click`, `browser_fill`, `browser_select`, `browser_press`, `browser_options`, `browser_links`, `browser_screenshot`,
`browser_eval`.

They work in a step on a test system for which Zeff keeps the QA browser open (`ZEFF_BROWSER_CDP`; paths are on `ZEFF_TEST_URL`):
signed in to the CMS, the site's HTTP basic auth sent by the browser itself. The server opens one tab of its own and keeps it between
calls — a click works on the page opened before — and closes only that tab. Anywhere else a tool says what is missing.

Opening waits for the document, not for every tracker (then up to 5 s for the load), so a slow site doesn't stall the agent.

When this plugin is on, Zeff tells the agents to use these tools for the QA browser and for screenshots instead of writing
Playwright scripts.

Needs `exec` (it starts `node ./server.mjs`) and a Zeff that gives plugin programs `ZEFF_NODE_MODULES` (for `playwright-core`).
