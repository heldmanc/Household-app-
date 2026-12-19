# Unser Haushalt 🐾

Gemeinsamer Putzplan mit zwei Tuxedo-Katzen. Aufgaben nach Räumen, jede mit eigenem Rhythmus, Aufwandspunkten und Stempeln, wer was gemacht hat.

## Funktionen
- Bereiche und Aufgaben mit Rhythmus: täglich, 2× pro Woche, wöchentlich, alle 2/3 Wochen, ab und zu, nach Bedarf
- Kachel antippen = Stempel setzen, nochmal antippen = wieder weg
- Aufgaben oder ganze Bereiche übernehmen
- Aufwandspunkte (Dauer + Beliebtheit) mit gemeinsamem Konfigurator
- Wochen- und 4-Wochen-Bilanz, übernommene Last pro Person
- Anmeldung über Claude-Konto, 1–8 Personen, Profil mit Name, Emoji oder Bild

## Aufbau
| Datei | Inhalt |
| --- | --- |
| `logic.js` | Reine Logik ohne Oberfläche (Rhythmen, Punkte, Anmeldung, Speichern, Migrationen) |
| `app.js` / `app.css` | Oberfläche |
| `index.html` | Wird mit `npm run build` aus `logic.js` erzeugt; enthält den gespeicherten Zustand |

Die App läuft als Claude-Artifact. Gespeichert wird über die Plattform (`artifact.publish`), angemeldet über `user.id()`.

## Tests
```
npm install
npm test            # alles
npm run test:unit   # Logik ("Backend")
npm run test:e2e    # Frontend + Nutzerabläufe im Browser (Playwright)
```

Definition of Done: Jede Änderung bringt Tests auf allen betroffenen Ebenen mit, `npm test` ist grün, Handy-Ansicht und Dark Mode sind geprüft.
