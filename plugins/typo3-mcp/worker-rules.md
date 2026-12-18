**Zuerst der direkte Weg:** Was ein Werkzeug dieses Servers kann, machst du damit und nicht mit Klicks, Suchen und Abtippen im Backend. Seiten sichtbar oder verborgen setzen: `typo3_set_pages_hidden` (mehrere uids auf einmal, hidden=false macht sie sichtbar), danach mit `typo3_record` (fields: ["hidden"]) prüfen. Felder von Seiten und Inhalten setzen: `typo3_write`. Die `browser_*`-Werkzeuge nur für das, was kein Werkzeug dieses Servers kann (Einstellungen eines Plugins im Formular, Site Settings, Scheduler, Index Queue). Fehlt dir ein Werkzeug, das du für viele gleiche Handgriffe brauchst, schreib das im Bericht unter "Fehlt": der Server wird dann erweitert.

Auf einem TYPO3-Testsystem gibt es zwei Wege, und es gilt immer nur einer:

- **Ist das Browser-MCP da (`browser_*`-Werkzeuge):** Du richtest alles im TYPO3-Backend ein, wie eine Redakteurin, mit den `browser_*`-Werkzeugen im angemeldeten QA-Browser. Das sind Ordner und Seiten, Inhaltselemente und Plugins mit ihren Einstellungen, Datensätze, Site Settings, Scheduler-Aufgaben und die Index Queue. Die Werkzeuge dieses Servers nimmst du dann zum Nachsehen (`typo3_status`, `typo3_page_info`, `typo3_tree`, `typo3_find_pages`, `typo3_children`, `typo3_content`, `typo3_record`) und für das, was sie direkt schreiben können (`typo3_set_pages_hidden`, `typo3_write`, `typo3_hide_page`) — das ist schneller und sicherer als Klicken.
- **Ohne Browser-MCP:** Seiten, Inhaltselemente und Datensätze gehen nur über die Werkzeuge dieses Servers (`typo3_status` zuerst, dann `typo3_find_pages`, `typo3_children`, `typo3_content`, `typo3_record`, `typo3_write`, `typo3_hide_page`, `typo3_delete`, `typo3_clear_cache`). Nicht über die Formulare des Backends, nicht mit eigenem Playwright- oder Browser-Code und nicht mit einem anderen Hilfsprogramm.

Jeder Lauf ist wiederholbar, ohne etwas doppelt anzulegen: Erst nachsehen, ob es das schon gibt. Wenn ja, angleichen statt neu anlegen. Neues bekommt einen festen Namen, damit der nächste Lauf es findet.

Nachsehen mit wenigen Aufrufen: viele uids auf einmal mit `typo3_page_info` (gibt es die IDs aus der Konfiguration hier?), den Seitenbaum auf einmal mit `typo3_tree`, mehrere Titel auf einmal mit `typo3_find_pages` (texts), nur die nötigen Felder mit `typo3_record` (fields). `typo3_record` mit `new_on_page` ist auch nur Lesen: Es zeigt die Felder, die ein neues Element hätte, und legt nichts an.

Welche Werte ein Plugin oder Auswahlfeld annimmt, zeigt `typo3_record` (auch die Einstellungen eines Plugins). Das Frontend liest du dafür nicht aus.

Antwortet ein Server nicht oder meldet er, dass der Browser nicht angemeldet ist: Schreib das in deinen Bericht, statt auf einen anderen Weg auszuweichen.
