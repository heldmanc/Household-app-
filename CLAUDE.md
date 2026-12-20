# Unser Haushalt – Hinweise für Claude

Gemeinsamer Putzplan mit Stempeln, Aufwandspunkten und Tuxedo-Katzen. Läuft als Claude-Artifact
(`https://claude.ai/artifact/KuzxmJ7n8SAoTqbHcDYuBv`, slug `992ae455-6abd-4e1e-8395-c89a84ac1741`).

## Architektur
| Datei | Rolle |
| --- | --- |
| `logic.js` | Reine Logik ohne DOM: Rhythmen, Stempel, Punkte, Vornehmen/Abhaken, Anmeldung, Migrationen, DB-Abbildung |
| `app.js` | Oberfläche, Datenbank-Anbindung (`db`), Diagnose (`logErr`, `diagText`, Bericht-Link) |
| `app.css` | Tuxedo-Design, hell/dunkel |
| `index.html` | Mit `npm run build` erzeugt; enthält nur noch den Startzustand (Fallback ohne Datenbank) |
| `scripts/build-pwa.js` | Baut die eigenständige, installierbare Web-App nach `dist/` + `Unser-Haushalt-App.zip` (Manifest, Icons, Service Worker) |

Daten liegen in der Artifact-Datenbank:
- `config/main` – Personen, Bereiche, Aufgaben, Zuständigkeiten
- `stamps/<Montag>_<Person>` – alle Stempel einer Person in einer Woche (jede Person schreibt nur ihre Dokumente)

Capabilities: `artifact`, `user`, `db`. Ohne `db` (Vorschau/Tests) fällt die App auf `artifact.publish` bzw. lokal zurück.

Eigenständige Web-App (PWA, `dist/`): läuft ohne Claude, Daten nur in `localStorage` des Geräts (kein Abgleich zwischen Personen). Installation: über https-Adresse öffnen → iPhone Safari „Teilen → Zum Home-Bildschirm“, Android Chrome „App installieren“. Getestet mit WebKit (iPhone 14) und Chromium (Pixel 7), offline inklusive.

## Arbeitsweise (für jede Änderung)
1. Zuerst offene Diagnose-Issues lesen: `curl -s "https://api.github.com/repos/heldmanc/Household-app-/issues?state=open&per_page=20"`.
2. Test zuerst (Bugfix = Regressionstest, der ohne Fix rot ist).
3. Kleinste Änderung, `npm test` komplett grün. Nie Tests überspringen oder abschwächen.
4. `VERSION` in `app.js` erhöhen.
5. Artifact aktualisieren: nur `app.js`, `app.css`, `logic.js` per patch (nie `index.html` überschreiben, solange alte Daten darin liegen könnten).
6. Commit sagt, was sich für den Nutzer ändert; `Fixes #<n>` bei Diagnose-Issues; push nur grün.

## Definition of Done
- Akzeptanzkriterien erfüllt und automatisiert getestet (Logik, Oberfläche, Nutzerabläufe, DB)
- Keine Konsolenfehler (Tests schlagen bei `console.error` fehl)
- Handy: 360 px ohne Seitwärtsscrollen, hell + dunkel lesbar, Tippflächen ≥ 40 px
- Eingaben überleben Live-Updates (kein Neuzeichnen während getippt wird), die App lädt sich nie selbst neu
- Fehler sichtbar: Speicherstatus in der Leiste, Fehler im Diagnose-Protokoll, nie nur Toast
- Datenmodell geändert → Migration in `readState` mit Test
- README und diese Datei aktuell

## Befehle
```
npm install
npm test            # alles
npm run test:unit   # Logik
npm run test:e2e    # Browser (Playwright: Chromium, WebKit/iPhone für PWA)
npm run build       # index.html aus Startzustand
npm run build:pwa   # installierbare Web-App + ZIP
npm run hooks       # pre-push-Hook aktivieren
```
