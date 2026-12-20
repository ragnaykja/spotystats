import * as auth from './auth.js';
import { api, ApiError, clearAllCaches } from './api.js';
import { t, langToggle, setLang } from './i18n.js';
import { $, $$, esc, img, state } from './util.js';
import { overview } from './views/overview.js';
import { tracks, artists, albums, genres } from './views/top.js';
import { trends, recent } from './views/trends.js';
import { library } from './views/library.js';
import { ath } from './views/ath.js';
import { history } from './views/history.js';
import { about, disclaimer, pawmade, REPO_URL } from './views/about.js';

const VIEWS = { overview, tracks, artists, albums, genres, trends, recent, library, ath, history, about };

const ICONS = {
  overview: '<path d="M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z"/>',
  tracks: '<path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3z"/>',
  artists: '<path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4"/>',
  albums: '<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2m0 14.5a4.5 4.5 0 1 1 4.5-4.5 4.5 4.5 0 0 1-4.5 4.5m0-5.5a1 1 0 1 0 1 1 1 1 0 0 0-1-1"/>',
  genres: '<path d="M11 2v20c-5.1-.5-9-4.8-9-10s3.9-9.5 9-10m2 0v9h9c-.5-4.8-4.2-8.5-9-9m0 11v9c4.8-.5 8.5-4.2 9-9z"/>',
  trends: '<path d="m16 6 2.3 2.3-4.9 4.9-4-4L2 16.6 3.4 18l6-6 4 4 6.3-6.3L22 12V6z"/>',
  recent: '<path d="M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2.1 5l-1.4 1.4A9 9 0 1 0 13 3m-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z"/>',
  library: '<path d="M4 6H2v14a2 2 0 0 0 2 2h14v-2H4zm16-4H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2m-1 9H9V9h10zm-4 4H9v-2h6zm4-8H9V5h10z"/>',
  ath: '<path d="M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z"/>',
  history: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm-1 7V3.5L18.5 9zM8 18v-5h2v5zm3 0v-8h2v8zm3 0v-3h2v3z"/>',
  about: '<path d="M12 1 3 5v6c0 5.6 3.8 10.7 9 12 5.2-1.3 9-6.4 9-12V5zm-1 6h2v2h-2zm0 4h2v6h-2z"/>',
};
const nav = () => [
  ['overview', t('Übersicht', 'Overview')],
  ['tracks', t('Top Songs', 'Top songs')],
  ['artists', t('Top Künstler', 'Top artists')],
  ['albums', t('Top Alben', 'Top albums')],
  ['genres', t('Genres', 'Genres')],
  ['trends', t('Entwicklung', 'Trends')],
  ['recent', t('Zuletzt gehört', 'Recently played')],
  ['library', t('Bibliothek', 'Library')],
  ['ath', t('All-Time-High', 'All-Time High')],
  ['history', t('Streaming-Verlauf', 'Streaming history')],
  ['about', t('Transparenz', 'Transparency')],
];
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

function logo() {
  return `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a5c"/><stop offset="1" stop-color="#b45cff"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lg)"/><rect x="7" y="16" width="4" height="9" rx="2" fill="#fff"/><rect x="14" y="8" width="4" height="17" rx="2" fill="#fff"/><rect x="21" y="12" width="4" height="13" rx="2" fill="#fff"/></svg>`;
}

function footer() {
  return `<footer class="foot">
    <p class="disclaimer">${disclaimer()}</p>
    <div class="foot-row">
      ${pawmade()}
      <span class="foot-links"><a href="#about">${t('Transparenz & Datenschutz', 'Transparency & privacy')}</a> · <a href="${REPO_URL}" target="_blank" rel="noopener">${t('Quellcode', 'Source code')}</a> · <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noopener">${t('Zugriff widerrufen', 'Revoke access')}</a></span>
    </div>
  </footer>`;
}

/** Bind DE/EN buttons; `redraw` repaints the current screen in the new language. */
function bindLang(root, redraw) {
  $$('[data-lang]', root).forEach(
    (b) =>
      (b.onclick = () => {
        setLang(b.dataset.lang);
        redraw();
      }),
  );
}

// ---------- entry ----------
async function main() {
  if (location.hostname === 'localhost') {
    location.replace(location.href.replace('//localhost', '//127.0.0.1'));
    return;
  }
  auth.purgeLegacyStorage();
  let callbackError = null;
  try {
    await auth.handleCallback();
  } catch (e) {
    callbackError = e.message;
  }
  if (!auth.getClientId()) return renderSetup();
  if (!auth.isLoggedIn()) {
    // Tokens are never stored, so a reload needs a fresh (silent) Spotify login.
    if (!callbackError && auth.shouldAutoLogin()) return auth.login();
    return renderLogin(callbackError);
  }
  try {
    state.me = await api('/me');
  } catch (e) {
    auth.logout();
    if (e instanceof ApiError && e.status === 403) {
      return renderLogin(
        t(
          'Spotify verweigert den Zugriff. Prüfe im Developer Dashboard unter „User Management“, ob dein Spotify-Account dort eingetragen ist, und dass der Besitzer der Spotify-App Premium hat.',
          'Spotify denied access. In the developer dashboard, check under “User Management” that your Spotify account is listed, and that the owner of the Spotify app has Premium.',
        ),
        true,
      );
    }
    return renderLogin(e.message);
  }
  renderShell();
  route();
}

// ---------- setup & login ----------
function onboardFrame(inner) {
  return `<main class="onboard">
    <div class="onboard-top">${langToggle()}</div>
    <div class="brand big">${logo()}<span>Spotystats</span></div>
    ${inner}
    ${privacyCard()}
    <p class="disclaimer center">${disclaimer()}</p>
    <p class="center">${pawmade()}</p>
  </main>`;
}

function renderSetup(err) {
  document.body.innerHTML = onboardFrame(`
    <div class="card setup">
      <h1>${t('Einmalige Einrichtung', 'One-time setup')}</h1>
      <p class="muted">${t(
        'Spotify gibt Hör-Daten nur an „Apps“ heraus, die im Spotify-Developer-Bereich angelegt sind. Deshalb legst du dir einmalig eine eigene an – das dauert 2 Minuten und ist kostenlos. So läuft die Verbindung ausschließlich zwischen dir und Spotify.',
        'Spotify only hands out listening data to “apps” registered in its developer dashboard. So you create your own once – it takes 2 minutes and is free. That way the connection is strictly between you and Spotify.',
      )}</p>
      <ol class="steps">
        <li>${t('Öffne', 'Open')} <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a>, ${t('melde dich an und klicke', 'log in and click')} <b>Create app</b>.</li>
        <li>${t('Name & Beschreibung beliebig. Bei <b>Redirect URIs</b> genau das eintragen:', 'Any name & description. Under <b>Redirect URIs</b> enter exactly:')}
          <div class="copy"><code id="ru">${esc(auth.redirectUri())}</code><button class="btn ghost sm" id="copyRu">${t('Kopieren', 'Copy')}</button></div>
          ${t('Bei <b>Which API/SDKs</b> „Web API“ anhaken, speichern.', 'Under <b>Which API/SDKs</b> tick “Web API” and save.')}</li>
        <li>${t('In den App-Einstellungen die <b>Client ID</b> kopieren und hier einfügen.', 'Copy the <b>Client ID</b> from the app settings and paste it here.')}</li>
      </ol>
      <form id="cidForm" class="row-form">
        <input id="cid" placeholder="${t('Client ID (32 Zeichen)', 'Client ID (32 characters)')}" autocomplete="off" spellcheck="false" required pattern="[A-Za-z0-9]{32}">
        <button class="btn primary">${t('Weiter', 'Continue')}</button>
      </form>
      ${err ? `<p class="error">${esc(err)}</p>` : ''}
      <p class="hint">${t(
        'Hinweis: Spotify verlangt für solche Apps, dass ihr Besitzer Spotify Premium hat. Weitere Personen (max. 5) kannst du dort unter „User Management“ freischalten. Die Client ID ist kein Geheimnis und wird nur in diesem Tab gemerkt, bis du ihn schließt.',
        'Note: Spotify requires the owner of such an app to have Spotify Premium. You can add up to 5 more people under “User Management”. The Client ID is not a secret and is only kept in this tab until you close it.',
      )}</p>
    </div>`);
  bindLang(document.body, () => renderSetup(err));
  $('#copyRu').onclick = () => {
    navigator.clipboard.writeText(auth.redirectUri());
    $('#copyRu').textContent = t('Kopiert ✓', 'Copied ✓');
  };
  $('#cidForm').onsubmit = (e) => {
    e.preventDefault();
    auth.setClientId($('#cid').value);
    renderLogin();
  };
}

function renderLogin(err, showReset) {
  document.body.innerHTML = onboardFrame(`
    <div class="card login">
      <h1>${t('Deine Musik in Zahlen', 'Your music in numbers')}</h1>
      <p class="muted">${t('Top-Songs, Künstler, Alben, Genres, Hörzeiten, Stream-Zahlen – und deine persönliche All-Time-High-Playlist.', 'Top songs, artists, albums, genres, listening times, stream counts – and your personal All-Time High playlist.')}</p>
      <button class="btn spotify" id="loginBtn">${t('Mit Spotify anmelden', 'Log in with Spotify')}</button>
      ${err ? `<p class="error">${esc(err)}</p>` : ''}
      <button class="link" id="resetBtn">${showReset ? t('Client ID ändern', 'Change Client ID') : t('Andere Client ID verwenden', 'Use a different Client ID')}</button>
    </div>`);
  bindLang(document.body, () => renderLogin(err, showReset));
  $('#loginBtn').onclick = () => auth.login();
  $('#resetBtn').onclick = () => {
    auth.logout();
    renderSetup();
  };
}

function privacyCard() {
  return `<details class="card privacy">
    <summary><b>🔒 ${t('Sicher & privat', 'Safe & private')}</b> – ${t('was passiert mit meinen Daten?', 'what happens to my data?')}</summary>
    <ul>
      <li><b>${t('Kein Server, keine Datenbank, kein Tracking, keine Cookies.', 'No server, no database, no tracking, no cookies.')}</b> ${t('Die App läuft komplett in deinem Browser und spricht nur direkt mit Spotify.', 'The app runs entirely in your browser and only talks directly to Spotify.')}</li>
      <li><b>${t('Nichts wird dauerhaft gespeichert.', 'Nothing is stored permanently.')}</b> ${t('Anmeldung und Daten existieren nur in diesem Tab. Tab schließen = alles weg.', 'Login and data only exist in this tab. Close the tab = everything is gone.')}</li>
      <li><b>${t('Dein Passwort sieht die App nie.', 'The app never sees your password.')}</b> ${t('Du meldest dich direkt bei Spotify an.', 'You log in directly at Spotify.')}</li>
      <li><b>${t('Offener Quellcode.', 'Open source.')}</b> <a href="${REPO_URL}" target="_blank" rel="noopener">${REPO_URL.replace('https://', '')}</a></li>
    </ul>
    <p class="small muted">${t('Ausführlich und ehrlich – auch dazu, wer technisch trotzdem etwas mitbekommt:', 'In detail and honestly – including who can still technically see something:')} <a href="#about">${t('Transparenz-Seite', 'transparency page')}</a></p>
  </details>`;
}

// The transparency page must be readable without logging in.
function renderPublicAbout() {
  document.body.innerHTML = `<main class="onboard wide"><div class="onboard-top"><a class="btn ghost sm" href="#" id="back">← ${t('Zurück', 'Back')}</a>${langToggle()}</div>
    <div class="view">${about.render()}</div>${footer()}</main>`;
  bindLang(document.body, renderPublicAbout);
  $('#back').onclick = (e) => {
    e.preventDefault();
    history.replaceState(null, '', location.pathname);
    main();
  };
  scrollTo(0, 0);
}

// ---------- shell & routing ----------
function renderShell() {
  const me = state.me;
  document.body.innerHTML = `
  <div class="app">
    <aside class="side">
      <div class="brand">${logo()}<span>Spotystats</span></div>
      <nav>${nav().map(([k, l]) => `<a href="#${k}" data-route="${k}">${icon(k)}<span>${l}</span></a>`).join('')}</nav>
      <div class="side-foot">
        ${langToggle()}
        <div class="me">
          ${img(me.images) ? `<img src="${esc(img(me.images))}" alt="">` : `<div class="avatar">${esc((me.display_name || '?')[0])}</div>`}
          <div><div class="me-name">${esc(me.display_name || me.id)}</div><button class="link" id="logout">${t('Abmelden', 'Log out')}</button></div>
        </div>
      </div>
    </aside>
    <div class="main-col"><main id="view" class="view"></main>${footer()}</div>
  </div>`;
  bindLang(document.body, () => {
    renderShell();
    route();
  });
  $('#logout').onclick = () => {
    auth.logout();
    clearAllCaches();
    state.me = null;
    state.history = null;
    history.replaceState(null, '', location.pathname);
    renderLogin();
  };
}

let routeSeq = 0;
async function route() {
  if (!state.me) {
    if (location.hash === '#about') renderPublicAbout();
    return;
  }
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'overview';
  const v = VIEWS[name];
  state.timers.forEach(clearInterval);
  state.timers = [];
  $$('nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
  const view = $('#view');
  if (!view) return;
  const seq = ++routeSeq;
  view.innerHTML = `<div class="loading"><div class="spinner"></div></div>`;
  scrollTo(0, 0);
  try {
    const html = await v.render();
    if (seq !== routeSeq) return;
    view.innerHTML = html;
    await v.mount?.(view);
  } catch (e) {
    if (seq !== routeSeq) return;
    console.error(e);
    view.innerHTML = `<div class="card error-card"><h2>${t('Da ist was schiefgelaufen', 'Something went wrong')}</h2><p>${esc(e.message)}</p><button class="btn" id="reloadBtn">${t('Neu laden', 'Reload')}</button></div>`;
    $('#reloadBtn', view).onclick = () => location.reload();
  }
}

addEventListener('hashchange', route);

if (location.hash === '#about' && !location.search.includes('code=') && !auth.shouldAutoLogin()) {
  auth.purgeLegacyStorage();
  renderPublicAbout();
} else {
  main();
}
