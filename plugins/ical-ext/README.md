# Calendar subscriptions (ical-ext)

**Any calendar's appointments in Zeff's calendar** through its private iCal link: Google, Outlook and Microsoft 365, Apple iCloud,
Fastmail, Proton, Nextcloud, and any other service that gives such a link. Repeating appointments come as each occurrence, moved and
cancelled occurrences as the service has them, in their time zones. Zeff only reads: nothing is written back. Built from Zeff's kit
only: a package (a page and a flow), two lambdas and one store. The appointments are kept by the kernel's `events.save`; nothing in
Zeff's kernel knows iCal.

## For you

**Setting it up**

1. Install the plugin and its package (*install and allow what it asks*): the page **Calendar subscriptions**.
2. On that page, copy a calendar's private iCal link from its service (the page says where each service keeps it: a link that ends in
   `.ics` or starts with `webcal://`) and press **Add calendar**. It is read at once.
3. Add more with **Add another calendar**, up to 10. **Remove** stops reading one, and its appointments leave Zeff's calendar.

**What you get.** Each subscribed calendar appears in Zeff's calendar under *Other calendars*, with the name and colour its service
gives it. It holds the appointments from a month back to half a year ahead, read again every 30 minutes (and in the Sync menu). In
the calendar settings you can hide it, recolour it, or set whether it counts as busy for free times and meeting suggestions. Free
appointments (*show as free*) are kept as free and tentative ones as tentative.

**The link is a key.** Anyone with a calendar's private link can read that calendar. Zeff keeps the links sealed, as it keeps
passwords. The page never shows them again, only each calendar's name and the address of its server. A message about a link that
fails names that server, never the link.

**When it can't read.** If a calendar can't be read (its service is down, the link was renewed or withdrawn), the others are read all
the same and that one keeps what Zeff had of it. The page says what went wrong next to it. A refused link (401, 403, 404, 410) needs
copying again from the service.

## How it is built

- `lambdas/ical.read`: each link of the setting `ICAL_FEEDS` (one per line) fetched and read. It unfolds the lines, then reads
  `VEVENT`s with `RRULE` (daily, weekly, monthly, yearly; `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY` with ordinals, `BYMONTHDAY`, `BYMONTH`,
  `BYSETPOS`), `RDATE`, `EXDATE`, moved occurrences (`RECURRENCE-ID`), `STATUS:CANCELLED`, `TRANSP`, `TZID` (IANA names and the Windows
  names Outlook writes), all-day and floating times. It returns what `events.save` takes, and `known`: the ids of all the links kept.
- `lambdas/ical.status`: what the page shows (each link's number, host, name, appointments, error). It reads no calendar.
- The flow `ical.sync`: `ical.read`, then `events.save` (`source: ical-ext`, with `known`: so the calendar of a link removed goes,
  and one that couldn't be read this time keeps its appointments), then the store `feeds` with what each link gave. It is manual,
  every 30 minutes and in the Sync menu. It asks for its own source (`sync: ical-ext`) and its own store, nothing else.
- The page's block `ical.page`: a short wizard while no link is kept, then the calendars. It adds and removes links with the kernel's
  `plugin.save-setting` (`add`: one more line, `drop`: line n), only by your click.

The lambda `ical.read` may reach any public web address (`web: ["*"]`, never a private network: a calendar can live on any server)
and reads only the `ICAL_FEEDS` setting. At most 10 links, 5 MB per calendar, 500 occurrences per series and 4000 appointments per
calendar.

Tested against calendars kept in memory with made-up appointments (Zeff: `tests/ical-ext.test.ts`).
