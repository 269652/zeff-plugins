# Repair monitor

Enable this plugin and install its Workspace package. Open **Repair monitor** from the menu.
Refresh to read the account's current counts. No external service or AI is involved.

Requires a Zeff version with `kit.health.repairs`. The local flow reads kit health but returns only
aggregate measurements to the page. The median starts at the first failure and ends at the first
successful use after a tracked change. A dash means there is no sample. Recurrence means the same
problem returned, not necessarily that the change caused it. Older problems expire.
