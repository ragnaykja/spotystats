# Spotystats

Deine Spotify-Statistiken als lokale Web-App: Top-Songs, Top-Künstler, Genres, Hörzeiten,
dein kompletter Hörverlauf und eine **All-Time-High-Playlist**, die direkt in deinem Account landet.

**Online:** https://ragnaykja.github.io/spotystats/

## Einmalige Einrichtung

Spotify gibt Hör-Daten nur an „Apps“ aus dem eigenen Developer-Bereich heraus:

1. https://developer.spotify.com/dashboard → **Create app**
2. Redirect URI eintragen, API: **Web API**
   - Online-Version: `https://ragnaykja.github.io/spotystats/`
   - Lokal: `http://127.0.0.1:8888/`
3. Client ID kopieren und in der App einfügen

Spotify-Vorgaben für private Apps: Der Besitzer der Spotify-App braucht Premium, und pro App können
höchstens 5 Personen (im Dashboard unter „User Management“) freigeschaltet werden. Wer nicht
freigeschaltet ist, legt sich einfach eine eigene App an und nutzt deren Client ID.

Optional: In `js/config.js` lässt sich eine Client ID fest eintragen, dann entfällt die Einrichtung
für dich und deine freigeschalteten Personen.

## Lokal starten

```bash
./start.sh
```

Danach http://127.0.0.1:8888 öffnen (nicht `localhost`, das lässt Spotify nicht zu).

## Echte All-Time-Zahlen

Über die Schnittstelle liefert Spotify nur Ranglisten (höchstens ca. 1 Jahr) und keine Play-Counts.
Für alles seit Account-Start: unter https://www.spotify.com/account/privacy/ den
**erweiterten Streaming-Verlauf** anfordern, das ZIP entpacken und die JSON-Dateien unter
„Kompletter Verlauf“ importieren. Die Auswertung bleibt lokal im Browser.
