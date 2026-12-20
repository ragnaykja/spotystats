#!/bin/sh
# Startet Spotystats lokal auf http://127.0.0.1:8888
cd "$(dirname "$0")"
echo "Spotystats läuft auf http://127.0.0.1:8888  (Beenden mit Strg+C)"
( sleep 1; open "http://127.0.0.1:8888" 2>/dev/null ) &
exec python3 -m http.server 8888 --bind 127.0.0.1
