# Einkaufsliste

Eine interaktive Einkaufsliste im Look eines linierten Notizblocks – gebaut mit Vibe Coding und Claude.

**Live:** https://syper937.github.io/Einkaufsliste/

## Startseite
Die App startet mit drei Kacheln: **Einkaufsliste**, **Rezepte** und **Essensplan**. Oben rechts geht es zum **Konto**. Jede Kachel zeigt gleich das Wichtigste – wie viel noch offen ist, wie viele Rezepte es gibt und was heute auf dem Plan steht.

## Essensplan
- Eine feste Woche von Montag bis Sonntag untereinander – ohne Datum und ohne Kalenderwoche; der heutige Wochentag ist markiert
- Unter jedem Tag ein Freifeld für eigene Einträge, z. B. „Reste“ oder „Essen bei Oma“
- **„+ Rezept einfügen“** wählt ein gespeichertes Rezept aus dem Rezeptbuch (mit Suche); antippen öffnet das Rezept, × nimmt es wieder aus dem Plan
- „Heute“ springt zum heutigen Wochentag
- Ältere Einträge, die noch nach Datum gespeichert waren, werden einmalig übernommen: die der aktuellen Woche landen auf den passenden Wochentagen, alle alten bleiben unter `essensplan-alt` im Speicher
- Alles wird sofort gespeichert

Die Kacheln **Sportplan**, **Gewicht** und **Syper-Learning** erscheinen nur bei Konten, die dafür freigegeben sind (Supabase-Tabelle `app_access`).

## Sportplan
- Persönliche feste Woche von Montag bis Sonntag: Sportart, Uhrzeit, Dauer und Notiz, mehrere Einträge pro Tag
- Antippen ändert, verschiebt auf einen anderen Tag oder löscht einen Eintrag
- Gehört zum Konto, nicht zum Haushalt: Er ist auf allen eigenen Geräten gleich, niemand sonst sieht ihn

## Gewichtsverlauf
- Datum frei wählen und Körpergewicht in kg eintragen (Komma oder Punkt), je Tag ein Wert
- Das Diagramm darunter passt sich bei jedem Eintrag an; antippen zeigt Wert und Datum
- Ein Eintrag in der Liste lässt sich antippen und dann ändern oder löschen
- Gehört wie der Sportplan nur zum eigenen Konto. Die Startseite zeigt nur das Datum des letzten Eintrags, nicht das Gewicht

## Einkaufsliste – Funktionen
- Artikel mit Kategorie, Menge und Einheit (g, kg, Liter, Bund, Dose …) eintragen (grüner Knopf „hinzufügen“), abhaken, mit der roten Mülltonne löschen
- Erledigte Artikel lassen sich mit dem Kreispfeil ↺ wieder auf „offen“ setzen
- Artikel und Kategorien per Ziehen am Griff ⠿ verschieben (auch mit dem Finger)
- Der Stift neben einem Artikel (oder Doppeltippen) öffnet ihn zum Bearbeiten: Name, Menge, Einheit und Kategorie
- Ohne Anmeldung bleibt die Liste nur im Browser des Geräts
- Mit Anmeldung ist es eine **gemeinsame Liste** für den Haushalt (siehe unten)
- Funktioniert nach dem ersten Öffnen auch offline

## Gemeinsamer Haushalt
Mit Anmeldung teilen sich alle im Haushalt **Einkaufsliste, Rezepte mit Fotos und Essensplan**.
- Anmelden über das Konto-Symbol auf der Startseite (E-Mail und Passwort). Konten und Haushalte werden im Supabase-Dashboard angelegt, siehe `supabase/einkaufsliste.sql`
- Auf der Kontoseite lässt sich das Passwort ändern oder per E-Mail zurücksetzen. Dafür muss die Adresse der Kontoseite in Supabase unter Authentication → URL Configuration → Redirect URLs stehen
- Änderungen gehen sofort in die gemeinsame Liste, neue Einträge der anderen erscheinen nach wenigen Sekunden
- Ohne Internet geht alles weiter und wird später abgeglichen
- Übertragen werden nur Änderungen. Ändern zwei Personen dasselbe Feld eines Artikels, gilt der Stand, der zuletzt abgeglichen wurde. Löschen gewinnt immer
- Beim ersten Anmelden wird die Liste vom Gerät mit der gemeinsamen zusammengeführt, gleiche Artikel stehen nur einmal da
- **Rezepte:** Ändert jemand ein Rezept, das gleichzeitig gelöscht wird, bleibt es erhalten. Das unveränderte Beispielrezept wird nicht geteilt. Gibt es ein Rezept beim ersten Anmelden in zwei Fassungen, bleiben beide
- **Essensplan:** Beim ersten Anmelden werden beide Pläne zusammengeschrieben, danach gilt je Tag die letzte Änderung
- **Fotos** liegen in einem geschützten Speicher bei Supabase (`rezeptfotos`) und werden auf jedes Gerät geladen

## Rezeptbuch
Auf der Startseite die Kachel **„Rezepte“** antippen. Das Rezeptbuch hat bewusst ein schlichtes, klares Design – der Notizblock-Look bleibt der Einkaufsliste vorbehalten.
- Neues Rezept mit zwei Reitern: **Selbst eintippen** oder **Aus Foto oder Text**
- **Aus Bildschirmfoto lesen:** Bildschirmfoto einer Rezeptbeschreibung (z. B. Instagram) auswählen – die App liest den Text auf dem Gerät heraus (Tesseract, deutsche Sprachdaten) und füllt das Rezept aus. Instagram-Oberfläche wie Likes und Kommentare wird herausgefiltert, überlappende Bildschirmfotos werden zusammengeführt
- Symbole oben rechts: Rezeptbuch sichern, Sicherung laden, Hilfe – jede Aktion fragt vorher mit Ja/Nein nach
- Rezepte mit Zutaten (Menge + Kategorie) und nummerierten Zubereitungsschritten aufschreiben, ändern, löschen
- Neue Rezepte starten mit drei Schritten, „+ weiteren Schritt“ hängt den nächsten an; leere Schritte fallen beim Speichern weg
- Portionen mit − / + umstellen – die Mengen rechnen sich mit
- Haken weg bei allem, was schon zu Hause ist, dann **„auf die Einkaufsliste“**: die Zutaten landen in der richtigen Kategorie; was schon offen auf der Liste steht, kommt nicht doppelt dazu
- **Rezepttext einfügen & erkennen:** kompletten Text (z. B. Instagram-Beschreibung) einfügen – Titel, Portionen, Link, Zutaten mit Menge und Kategorie sowie die Schritte füllen sich von selbst. Läuft offline, nur mit Regeln, danach kurz prüfen
- Link-Feld pro Rezept: im Rezept steht dann „▶ Video auf Instagram ansehen“
- **Fotos** pro Rezept (Kamera oder Mediathek, mehrere möglich): werden verkleinert gespeichert, antippen vergrößert, in der Liste als Vorschaubild
- **Rezeptbuch sichern / Sicherung laden:** eine Datei mit allen Rezepten und Fotos – zum Aufheben, für ein neues Handy oder für Freunde
- **Instagram:** Knopf „aus Zwischenablage“ legt sofort ein neues Rezept aus kopiertem Text an. Anleitung für einen iPhone-Kurzbefehl, der Beschreibung und Link zusammen kopiert, steht in der App unter „So holst du Rezepte aus Instagram“
- Suchfeld über den Rezepten findet Titel, Zutaten und Zubereitung („kase“ findet auch „Käse“)
- Zutaten, die schon als erledigt auf der Einkaufsliste stehen, werden wieder auf offen gesetzt statt doppelt eingetragen (gilt auch beim Eintippen in der Einkaufsliste)
- Alle Teile (Liste, Rezepte, Essensplan) teilen sich den Speicher im Browser. Ohne Anmeldung verlässt nichts das Gerät

## Auf dem iPhone als App
In Safari öffnen → Teilen-Symbol → **„Zum Home-Bildschirm“**.

Wichtig: Die App immer über das Symbol auf dem Home-Bildschirm öffnen. Safari löscht Daten von Websites, die 7 Tage nicht im Browser geöffnet wurden – für Apps auf dem Home-Bildschirm gilt das nicht. Ab und zu „Rezeptbuch sichern“ schadet trotzdem nicht.

## Dateien
| Datei | Wozu |
| --- | --- |
| `index.html` | Die Startseite mit den drei Kacheln |
| `liste/index.html` | Die Einkaufsliste (Design und Logik) |
| `liste/menge.js` | Einheiten; zerlegt eine Menge in Zahl und Einheit |
| `essensplan/index.html` | Der Essensplan |
| `rezepte/index.html` | Das Rezeptbuch |
| `rezepte/bildtext.js` | Bereitet Bildschirmfotos vor und schickt sie an die Texterkennung |
| `rezepte/ocr/` | Texterkennung: Tesseract-Engine (WebAssembly), deutsche Sprachdaten, Hintergrund-Worker `leser.js` |
| `rezepte/fotos.js` | Speichert die Fotos in IndexedDB (größerer Speicher im Browser) |
| `rezepte/erkennen.js` | Erkennt Zutaten und Schritte in eingefügtem Text |
| `sport/index.html`, `sport/sportplan.js` | Der persönliche Sportplan: Seite, Daten und Abgleich |
| `gewicht/index.html`, `gewicht/gewicht.js`, `gewicht/diagramm.js` | Der Gewichtsverlauf: Seite, Daten mit Abgleich und Diagramm |
| `konto/index.html` | An- und Abmelden, Passwort ändern und zurücksetzen |
| `teilen/anmeldung.js` | Anmeldung bei Supabase und Zugriff auf die Datenbank |
| `teilen/zusammenfuehren.js` | Regeln, wie Gerät und gemeinsame Liste zusammengeführt werden |
| `teilen/freigaben.js` | Welche besonderen Kacheln das Konto sehen darf |
| `teilen/abgleich.js` | Holt und sendet Änderungen, enthält den Abgleich der Einkaufsliste |
| `teilen/kueche.js` | Regeln für Rezepte und Essensplan |
| `teilen/kueche-abgleich.js` | Abgleich von Rezepten, Fotos und Essensplan |
| `supabase/einkaufsliste.sql` | Tabellen und Zugriffsregeln der Einkaufsliste |
| `supabase/sportplan.sql` | Tabelle und Zugriffsregeln des Sportplans |
| `supabase/gewicht.sql` | Tabelle und Zugriffsregeln des Gewichtsverlaufs |
| `supabase/kueche.sql` | Tabellen, Fotospeicher und Zugriffsregeln für Rezepte und Essensplan |
| `schrift.woff` | Die Handschrift (Einkaufsliste und ihre Kachel) |
| `manifest.webmanifest` | Name und Symbol für den Home-Bildschirm |
| `sw.js` | Speichert die App zwischen, damit sie offline startet |
| `icon-180.png`, `icon-512.png` | App-Symbole |

## Texterkennung
[Tesseract](https://github.com/tesseract-ocr/tesseract) über [tesseract.js-core](https://github.com/naptha/tesseract.js-core) und die Sprachdaten aus [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast), jeweils Apache License 2.0 (siehe `rezepte/ocr/LICENSE-*.txt`).

## Schrift
Handschrift „Caveat“ von Pablo Impallari, lizenziert unter der [SIL Open Font License 1.1](https://openfontlicense.org).
