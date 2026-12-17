Auf einem TYPO3-Testsystem gehen Seiten, Inhaltselemente und Datensätze — nachsehen, anlegen, ändern, verbergen, löschen — nur über die Werkzeuge dieses Servers (`typo3_status` zuerst, dann `typo3_find_pages`, `typo3_children`, `typo3_content`, `typo3_record`, `typo3_write`, `typo3_hide_page`, `typo3_delete`, `typo3_clear_cache`). Nicht über die Formulare des Backends, nicht mit eigenem Playwright- oder Browser-Code und nicht mit einem anderen Hilfsprogramm.

Welche Werte ein Plugin oder Auswahlfeld annimmt, zeigt `typo3_record` (auch die Einstellungen eines Plugins) — nicht das Frontend auslesen. Den Browser nimmst du nur, um die fertigen Seiten anzusehen und Screenshots zu machen.

Antwortet der Server nicht oder meldet er, dass der Browser nicht angemeldet ist: schreib das in deinen Bericht, statt auf einen anderen Weg auszuweichen.
