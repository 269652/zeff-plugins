# ADP World

Your payslips from ADP World in Zeff's documents.

- **Sync** (`adpworld.sync`, a step of the Sync menu, once a day): ADP World is opened in a fresh tab of the account's automation Chrome, the payslips are found in what the page loads (its JSON) and in its links, and each new one is downloaded as a PDF into the documents (source `adpworld` — each only once). Nothing in ADP changes.
- **Sign-in**: yours, in the automation Chrome — Zeff never types credentials. When the sign-in has run out, the sync says so; the notice's "Sign in" opens the sign-in page (setting *Sign-in address*).
- **Todos**: a todo's plan (its guided steps) offers *Payslips (ADP World)* where a task needs proof of income — the newest three, fetched first.
- **The scraper** is the driver lambda `adpworld.driver`. When ADP changes its page and no payslip is recognised, the sync says so; its tool `probe` shows what the page loads, to fit `adp.mjs` to it.

Settings: *Sign-in address* (default `https://online.emea.adp.com/signin/v1/?APPID=ADPworld&productId=d3012000-a7b7-6167-e053-f282530b58ef`), *Payslip address* (default `https://adpworld.adp.com/ADPWorld/`).
