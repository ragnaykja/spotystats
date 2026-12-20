import { t } from '../i18n.js';
import { pageHead } from '../util.js';

export const REPO_URL = 'https://github.com/ragnaykja/spotystats';

/** Short disclaimer used in the footer and on the login screen. */
export const disclaimer = () =>
  t(
    'Spotystats ist ein unabhängiges, nicht-kommerzielles Open-Source-Projekt und steht in keiner Verbindung zu Spotify AB. Es wird von Spotify weder unterstützt, geprüft noch gesponsert. Spotify ist eine Marke der Spotify AB.',
    'Spotystats is an independent, non-commercial open-source project and is not affiliated with Spotify AB. It is not endorsed, reviewed or sponsored by Spotify. Spotify is a trademark of Spotify AB.',
  );

// "Pawmade" – like handmade, but with paws.
export const pawmade = () => `<span class="pawmade" title="${t('Pawmade – wie handgemacht, nur mit Pfoten', 'Pawmade – like handmade, just with paws')}"><span aria-hidden="true">🐾</span> <b>Pawmade</b></span>`;

const SCOPES = () => [
  ['user-top-read', t('Deine Top-Songs und Top-Künstler lesen', 'Read your top songs and top artists'), t('für Top-Listen, Genres, Alben, Entwicklung', 'for top lists, genres, albums, trends')],
  ['user-read-recently-played', t('Deine zuletzt gehörten Songs lesen', 'Read your recently played songs'), t('für „Zuletzt gehört“', 'for “Recently played”')],
  ['user-read-currently-playing', t('Sehen, was gerade läuft', 'See what is playing right now'), t('für die „Läuft gerade“-Karte', 'for the “Now playing” card')],
  ['user-follow-read', t('Gefolgte Künstler lesen', 'Read followed artists'), t('nur die Anzahl', 'only the count')],
  ['user-library-read', t('Gespeicherte Songs lesen', 'Read saved songs'), t('für die Bibliothek-Statistiken', 'for library statistics')],
  ['playlist-read-private', t('Deine Playlists lesen', 'Read your playlists'), t('für Playlist-Statistiken und um eine bestehende All-Time-Playlist wiederzufinden', 'for playlist statistics and to find an existing All-Time playlist')],
  ['playlist-modify-private / -public', t('Playlists anlegen und befüllen', 'Create and fill playlists'), t('nur wenn du auf „Playlist erstellen“ klickst', 'only when you click “Create playlist”')],
  ['ugc-image-upload', t('Playlist-Cover hochladen', 'Upload playlist covers'), t('nur für das selbst erzeugte Cover deiner Playlist', 'only for the generated cover of your playlist')],
];

export const about = {
  render() {
    return `
    ${pageHead(t('Transparenz', 'Transparency'), t('Wie Spotystats funktioniert, was mit deinen Daten passiert – und was nicht. Offen und ehrlich.', 'How Spotystats works, what happens to your data – and what doesn’t. Open and honest.'))}

    <div class="notice">
      <b>${t('Kein offizielles Spotify-Produkt.', 'Not an official Spotify product.')}</b> ${disclaimer()}
    </div>

    <section class="about-grid">
      <div class="card prose">
        <h2>🧭 ${t('Was ist Spotystats?', 'What is Spotystats?')}</h2>
        <p>${t(
          'Ein privates Hobby-Projekt, das deine Spotify-Hördaten als Statistiken und Diagramme darstellt und daraus auf Wunsch Playlists erstellt. Kostenlos, ohne Werbung, ohne Account bei uns – es gibt gar keine Accounts.',
          'A private hobby project that turns your Spotify listening data into statistics and charts and, if you want, creates playlists from it. Free, no ads, no account with us – there are no accounts at all.',
        )}</p>
        <p>${t('Der komplette Quellcode ist öffentlich. Jeder kann nachlesen, was die App tut:', 'The complete source code is public. Anyone can check what the app does:')} <a href="${REPO_URL}" target="_blank" rel="noopener">${REPO_URL.replace('https://', '')}</a></p>
      </div>

      <div class="card prose">
        <h2>⚙️ ${t('Wie funktioniert das technisch?', 'How does it work technically?')}</h2>
        <div class="flow"><span>${t('Dein Browser', 'Your browser')}</span><i>⇄</i><span>Spotify</span></div>
        <p>${t(
          'Die App ist eine reine Webseite. Sie läuft <b>komplett in deinem Browser</b> und spricht <b>direkt</b> mit der offiziellen Spotify-Schnittstelle. Es gibt keinen eigenen Server, keine Datenbank und keine Zwischenstation, über die deine Daten laufen.',
          'The app is a plain web page. It runs <b>entirely in your browser</b> and talks <b>directly</b> to Spotify’s official API. There is no server of our own, no database and no middleman your data passes through.',
        )}</p>
        <p>${t(
          'Die Anmeldung läuft über Spotifys offiziellen Login (OAuth mit PKCE). Du gibst dein Passwort nur bei Spotify ein – <b>die App sieht es nie</b>. Spotify gibt der App danach einen zeitlich begrenzten Zugangsschlüssel.',
          'Login uses Spotify’s official sign-in (OAuth with PKCE). You only enter your password at Spotify – <b>the app never sees it</b>. Spotify then hands the app a time-limited access key.',
        )}</p>
      </div>

      <div class="card prose">
        <h2>💾 ${t('Was wird gespeichert?', 'What is stored?')}</h2>
        <p><b>${t('Dauerhaft: nichts.', 'Permanently: nothing.')}</b> ${t('Keine Cookies, kein localStorage, keine Datenbank – weder bei dir noch irgendwo sonst.', 'No cookies, no localStorage, no database – neither on your device nor anywhere else.')}</p>
        <p>${t('Damit die App funktioniert, merkt sie sich ein paar Dinge <b>nur in diesem Browser-Tab</b>, bis du ihn schließt:', 'To work at all, the app keeps a few things <b>only in this browser tab</b> until you close it:')}</p>
        <ul>
          <li>${t('Den Zugangsschlüssel von Spotify – nur im Arbeitsspeicher, beim Neuladen ist er weg.', 'The access key from Spotify – in memory only, gone on reload.')}</li>
          <li>${t('Deine Statistiken und einen geladenen Datenexport – ebenfalls nur im Arbeitsspeicher.', 'Your statistics and a loaded data export – also in memory only.')}</li>
          <li>${t('Im „Session Storage“ des Tabs (wird beim Schließen automatisch gelöscht): die Client ID (kein Geheimnis), die gewählte Sprache, einen Merker, dass du angemeldet warst, und während des Logins kurz zwei Einmal-Prüfwerte.', 'In the tab’s “session storage” (deleted automatically when you close it): the Client ID (not a secret), your chosen language, a flag that you were logged in, and briefly two one-time check values during login.')}</li>
        </ul>
      </div>

      <div class="card prose">
        <h2>👀 ${t('Wer bekommt trotzdem etwas mit?', 'Who can still see something?')}</h2>
        <p>${t('Ehrlicherweise lässt sich das im Internet nie ganz vermeiden:', 'To be honest, on the internet this can never be avoided completely:')}</p>
        <ul>
          <li><b>GitHub</b> ${t(
            'stellt die Webseite bereit (GitHub Pages). Wie jeder Webserver sieht GitHub technisch deine IP-Adresse, wenn du die Seite lädst. Auf diese Daten hat das Projekt keinen Zugriff.',
            'hosts the website (GitHub Pages). Like any web server, GitHub technically sees your IP address when you load the page. The project has no access to that data.',
          )} <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">${t('Datenschutz von GitHub', 'GitHub privacy statement')}</a></li>
          <li><b>Spotify</b> ${t(
            'verarbeitet deine Anmeldung und die Abfragen und liefert Cover-Bilder aus – so wie bei jeder App, die du mit Spotify verbindest.',
            'processes your login and the requests and serves cover images – like with any app you connect to Spotify.',
          )} <a href="https://www.spotify.com/legal/privacy-policy/" target="_blank" rel="noopener">${t('Datenschutz von Spotify', 'Spotify privacy policy')}</a></li>
          <li><b>${t('Sonst niemand.', 'Nobody else.')}</b> ${t('Keine Analyse-Tools, kein Tracking, keine Werbung, keine eingebundenen Fremd-Dienste, keine Schriftarten von Drittanbietern. Eine Sicherheitsregel (Content Security Policy) verhindert technisch, dass die Seite mit anderen Servern als Spotify spricht.', 'No analytics, no tracking, no ads, no embedded third-party services, no third-party fonts. A security rule (Content Security Policy) technically prevents the page from talking to any server other than Spotify.')}</li>
        </ul>
      </div>

      <div class="card prose wide">
        <h2>🔑 ${t('Welche Rechte die App anfragt – und warum', 'Which permissions the app requests – and why')}</h2>
        <table class="data scopes"><tbody>${SCOPES()
          .map(([s, what, why]) => `<tr><td><b>${what}</b><div class="muted small">${why}</div></td><td><code>${s}</code></td></tr>`)
          .join('')}</tbody></table>
        <p>${t(
          'Die App kann <b>nichts löschen</b>, nichts abspielen oder steuern, nichts in deinem Namen posten und sieht weder deine E-Mail-Adresse noch Zahlungsdaten. Playlists legt sie nur an, wenn du ausdrücklich auf den Button klickst.',
          'The app <b>cannot delete anything</b>, cannot play or control playback, cannot post on your behalf and sees neither your e-mail address nor payment details. It only creates playlists when you explicitly click the button.',
        )}</p>
        <p>${t('Zugriff jederzeit widerrufen:', 'Revoke access at any time:')} <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noopener">spotify.com/account/apps</a></p>
      </div>

      <div class="card prose">
        <h2>📊 ${t('Wie die Zahlen entstehen', 'Where the numbers come from')}</h2>
        <ul>
          <li>${t('Spotify gibt über die Schnittstelle <b>keine Stream-Zahlen</b> heraus, sondern nur Ranglisten für ca. 4 Wochen, 6 Monate und 1 Jahr. Spotify legt selbst fest, wie diese berechnet werden.', 'Spotify’s API provides <b>no stream counts</b>, only rankings for about 4 weeks, 6 months and 1 year. Spotify decides how these are calculated.')}</li>
          <li>${t('<b>Echte Stream-Zahlen</b> gibt es nur, wenn du deinen eigenen Datenexport von Spotify lädst. Als Stream zählt eine Wiedergabe ab 30 Sekunden.', '<b>Real stream counts</b> only exist if you load your own Spotify data export. A stream is a play of 30 seconds or more.')}</li>
          <li>${t('„Zuletzt gehört“ ist auf die letzten 50 Songs begrenzt. Genres liefert Spotify seit 2026 nicht mehr für alle Künstler.', '“Recently played” is limited to the last 50 songs. Since 2026 Spotify no longer provides genres for every artist.')}</li>
          <li>${t('Werte wie „Treue-Quote“ oder „Dauerbrenner“ sind eigene Berechnungen aus diesen Ranglisten – keine offiziellen Spotify-Kennzahlen.', 'Values like “loyalty” or “evergreens” are our own calculations from these rankings – not official Spotify metrics.')}</li>
        </ul>
      </div>

      <div class="card prose">
        <h2>🧩 ${t('Gut zu wissen', 'Good to know')}</h2>
        <ul>
          <li>${t('Spotify erlaubt privaten Apps nur bis zu 5 freigeschaltete Nutzer. Deshalb legst du dir für die Nutzung einmalig eine eigene, kostenlose „Spotify-App“ im Developer-Bereich an. Dafür braucht der Besitzer laut Spotify ein Premium-Abo.', 'Spotify only allows up to 5 approved users for private apps. That’s why you create your own free “Spotify app” in the developer dashboard once. According to Spotify, its owner needs a Premium subscription.')}</li>
          <li>${t('Fragen, Fehler, Ideen? Gern als Issue auf GitHub.', 'Questions, bugs, ideas? Feel free to open an issue on GitHub.')} <a href="${REPO_URL}/issues" target="_blank" rel="noopener">${t('Issue erstellen', 'Open an issue')}</a></li>
        </ul>
        <p class="pawline">${pawmade()}</p>
      </div>
    </section>`;
  },
};
