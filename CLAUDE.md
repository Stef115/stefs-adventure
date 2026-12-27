# Stefs Adventure

Browser-Spiel (Top-down, Tiles), inspiriert von One Piece. Nur für den Eigengebrauch.
Start per Doppelklick auf `index.html`: kein Build, keine Abhängigkeiten. Deshalb klassische
`<script>`-Tags statt ES-Module (Module laden nicht über `file://`).

## Sprache
- Alles, was im Spiel sichtbar ist (Texte, Namen, Meldungen), ist Englisch. Code-Kommentare und Chat sind Deutsch.

## Arbeitsweise
- Nie direkt auf `main` committen. Jede Version entsteht auf einem eigenen Branch (z. B. `v0.011`).
- Der Nutzer testet zuerst selbst. Erst nach seinem ausdrücklichen OK kommt der Stand auf `main`,
  bekommt einen Tag (z. B. `v0.011`) und wird gepusht.
- Dazu gehört immer ein GitHub-Release `vX` mit `Stefs-Adventure.zip` (per `git archive`, Ordner `Stefs Adventure/`).
  Update-Hinweis, Update-Knopf und `Update.bat` richten sich nach dem neuesten Release, nicht nach `main`.

## Versionierung
- Erste Version war `0.01`. Die aktuelle steht als `VERSION` in `js/config.js` und klein unten im Spiel.
- Kleine Änderung: letzte Stelle hoch (`0.011` → `0.012`). Große Änderung: `0.02`, `0.03`, ...
- Nach `0.05` langsamer zählen: auch große Neuerungen einzeln als `0.051`, `0.052`, ... (je eine pro Version, damit man sie
  zuordnen und einzeln testen kann). Nach `0.059` kommt `0.06`, nie `0.0510`, weil Versionen als Dezimalzahl verglichen werden.
- Ab `0.1` und bei jedem Schritt darüber: immer vorher den Nutzer fragen.

## Spielstände
- 3 Slots in `localStorage`. Alles, was gemerkt werden soll, gehört ins Objekt `game` (siehe `js/save.js`);
  es wird komplett gespeichert.
- Alte Spielstände müssen nach Updates weiter laden: neue Felder beim Laden mit Standardwerten ergänzen.

## README und Patch Notes (beide Englisch)
Gehören zu jeder Version und werden vor dem Commit auf `main` aktualisiert:
- `README.md`: Features, Steuerung, Installation und Versionsnummer müssen zum aktuellen Spiel passen.
- `PATCH_NOTES.txt`: neueste Version oben, nur was Spieler bemerken, gruppiert nach NEW / CHANGED / FIXED.
