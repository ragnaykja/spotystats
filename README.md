# Spotystats 🐾

Deine Spotify-Hördaten als Statistiken und Diagramme – Top-Songs, Künstler, Alben, Genres,
Entwicklung, Bibliothek, Stream-Zahlen und eine **All-Time-High-Playlist** direkt in deinem Account.
Deutsch & Englisch.

**Online:** https://ragnaykja.github.io/spotystats/

> **Kein offizielles Spotify-Produkt.** Spotystats ist ein unabhängiges, nicht-kommerzielles
> Open-Source-Projekt und steht in keiner Verbindung zu Spotify AB. Es wird von Spotify weder
> unterstützt, geprüft noch gesponsert. Spotify ist eine Marke der Spotify AB.

## Datenschutz – offen und ehrlich

- **Kein Server, keine Datenbank, kein Tracking, keine Cookies, keine Werbung.** Die App ist eine
  statische Webseite, läuft komplett im Browser und spricht nur direkt mit der Spotify-Schnittstelle.
- **Nichts wird dauerhaft gespeichert.** Der Zugangsschlüssel und alle Daten liegen nur im
  Arbeitsspeicher. Im *Session Storage* des Tabs (wird beim Schließen gelöscht) liegen nur
  Client ID, Sprache, ein „war angemeldet“-Merker und kurz die Einmal-Prüfwerte des Logins.
- **Login über Spotifys offiziellen OAuth-Flow mit PKCE** – die App sieht nie dein Passwort.
- **Nur nötige Rechte:** lesen + Playlists anlegen. Die App kann nichts löschen und nichts abspielen.
- **Ein importierter Datenexport** wird nur lokal gelesen und nie hochgeladen.
- **Wer trotzdem etwas mitbekommt:** GitHub (Hosting über GitHub Pages) sieht wie jeder Webserver
  technisch die IP-Adresse beim Laden der Seite; Spotify verarbeitet Login und Abfragen.
- Eine Content Security Policy verhindert, dass die Seite mit anderen Servern als Spotify spricht.
- Zugriff jederzeit widerrufen: https://www.spotify.com/account/apps/

Alle Details stehen in der App auf der Seite **Transparenz**.

## Einrichtung

Spotify gibt Hör-Daten nur an „Apps“ aus dem eigenen Developer-Bereich heraus:

1. https://developer.spotify.com/dashboard → **Create app**
2. Redirect URI eintragen, API: **Web API**
   - Online-Version: `https://ragnaykja.github.io/spotystats/`
   - Lokal: `http://127.0.0.1:8888/`
3. Client ID kopieren und in der App einfügen

Spotify-Vorgaben: Der Besitzer einer solchen App braucht Premium, und pro App können höchstens
5 Personen (unter „User Management“) freigeschaltet werden.

## Stream-Zahlen

Die Spotify-Schnittstelle liefert keine Play-Counts, nur Ranglisten (bis ca. 1 Jahr). Echte
Stream-Zahlen seit Account-Start gibt es über den eigenen Datenexport: unter
https://www.spotify.com/account/privacy/ den **erweiterten Streaming-Verlauf** anfordern, entpacken
und die JSON-Dateien unter „Streaming-Verlauf“ laden. Als Stream zählt eine Wiedergabe ab 30 Sekunden.

## Lokal starten

```bash
./start.sh
```

Danach http://127.0.0.1:8888 öffnen (nicht `localhost`, das lässt Spotify nicht zu).

---

**Pawmade** 🐾
