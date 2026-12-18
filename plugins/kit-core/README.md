# kit-core — shared building blocks

Plugins that are built on it list it in their manifest: `"uses": { "kit-core": "^1.0.0" }`, and call a block with a flow's
`lambda.invoke` (`{ "name": "kit.text.say", "event": {…} }`) or from a lambda with `context.zeff.call("lambda.invoke", …)` (name
`lambda.invoke` in its manifest's `zeff`).

| Block | What it does |
| --- | --- |
| `kit.text.say` | A text in the person's language from a plugin's own table; `{placeholders}` filled |
| `kit.http.classify` | What a service's HTTP answer means: ok · auth (sign in again) · rate (stop, next run) · retry · error |

Each has tests (`tests.json`) that run when the plugin is installed and on every change of a block — by the self-improvement layer
too, which checks them and everything built on them before a change stays (docs/rsi.md, "Changes go red first"). A change that breaks
what is built on a block is a new major version: dependents pinned to `^1` keep version 1 until they are adapted.
