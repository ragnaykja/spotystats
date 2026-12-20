import * as auth from './auth.js';
import { api, ApiError, getTop, getRecent, getNowPlaying, getCounts, getTracksByIds, searchTrackUri, savePlaylist } from './api.js';
import { barChart, meterList } from './charts.js';
import * as H from './history.js';

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('de-DE');
const num = (n) => (n == null ? '–' : nf.format(Math.round(n)));
const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)} %`);
const hrs = (ms) => num(ms / 36e5);
const mins = (ms) => num(ms / 6e4);
const dur = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
const dateFmt = (ts) => new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });
const img = (images, size = 'small') => {
  if (!images?.length) return '';
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  if (size === 'small') return (sorted.find((i) => (i.width || 0) >= 64) || sorted.at(-1)).url;
  return (sorted.find((i) => (i.width || 0) >= 300) || sorted.at(-1)).url;
};
/** Only allow https links to Spotify (defence in depth for data coming from outside). */
const safeUrl = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && /(^|\.)spotify\.com$/.test(url.hostname) ? url.href : '#';
  } catch {
    return '#';
  }
};
const artistNames = (t) => t.artists?.map((a) => a.name).join(', ') || '';
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'gestern' : `vor ${d} Tagen`;
}

const RANGES = [
  { id: 'short_term', label: '4 Wochen', long: 'der letzten 4 Wochen' },
  { id: 'medium_term', label: '6 Monate', long: 'der letzten 6 Monate' },
  { id: 'long_term', label: 'Ca. 1 Jahr', long: 'des letzten Jahres' },
];
const rangeOf = (id) => RANGES.find((r) => r.id === id);
const NEXT_RANGE = { short_term: 'medium_term', medium_term: 'long_term' };
const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => String(h));
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const state = {
  me: null,
  history: null,
  range: { tracks: 'short_term', artists: 'short_term', genres: 'medium_term' },
  timers: [],
};

const ICONS = {
  overview: '<path d="M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z"/>',
  tracks: '<path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3z"/>',
  artists: '<path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4"/>',
  genres: '<path d="M11 2v20c-5.1-.5-9-4.8-9-10s3.9-9.5 9-10m2 0v9h9c-.5-4.8-4.2-8.5-9-9m0 11v9c4.8-.5 8.5-4.2 9-9z"/>',
  recent: '<path d="M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2.1 5l-1.4 1.4A9 9 0 1 0 13 3m-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z"/>',
  ath: '<path d="M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z"/>',
  history: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm-1 7V3.5L18.5 9zM8 18v-5h2v5zm3 0v-8h2v8zm3 0v-3h2v3z"/>',
};
const NAV = [
  ['overview', 'Übersicht'],
  ['tracks', 'Top Songs'],
  ['artists', 'Top Künstler'],
  ['genres', 'Genres'],
  ['recent', 'Zuletzt gehört'],
  ['ath', 'All-Time-High'],
  ['history', 'Kompletter Verlauf'],
];
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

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
    if (e instanceof ApiError && e.status === 403) {
      return renderLogin(
        'Spotify verweigert den Zugriff. Prüfe im Developer Dashboard unter „User Management“, ob dein Account eingetragen ist, und dass der App-Besitzer Spotify Premium hat.',
        true,
      );
    }
    auth.logout();
    return renderLogin(e.message);
  }
  state.history = null;
  renderShell();
  addEventListener('hashchange', route);
  route();
}

// ---------- setup & login ----------
function renderSetup(err) {
  document.body.innerHTML = `
  <main class="onboard">
    <div class="brand big">${logo()}<span>Spotystats</span></div>
    <div class="card setup">
      <h1>Einmalige Einrichtung</h1>
      <p class="muted">Spotify erlaubt Zugriff auf deine Hör-Daten nur über eine eigene „App“ im Developer-Bereich. Das dauert 2 Minuten und ist kostenlos.</p>
      <ol class="steps">
        <li>Öffne <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a>, melde dich an und klicke <b>Create app</b>.</li>
        <li>Name & Beschreibung beliebig. Bei <b>Redirect URIs</b> genau das eintragen:
          <div class="copy"><code id="ru">${esc(auth.redirectUri())}</code><button class="btn ghost sm" id="copyRu">Kopieren</button></div>
          Bei <b>Which API/SDKs</b> „Web API“ anhaken, speichern.</li>
        <li>In den App-Einstellungen die <b>Client ID</b> kopieren und hier einfügen.</li>
      </ol>
      <form id="cidForm" class="row-form">
        <input id="cid" placeholder="Client ID (32 Zeichen)" autocomplete="off" spellcheck="false" required pattern="[A-Za-z0-9]{32}">
        <button class="btn primary">Weiter</button>
      </form>
      ${err ? `<p class="error">${esc(err)}</p>` : ''}
      <p class="hint">Hinweis: Spotify verlangt für solche privaten Apps, dass der Besitzer der App Spotify Premium hat. Weitere Personen (max. 5) kannst du unter „User Management“ freischalten. Die Client ID ist kein Geheimnis und wird nur in diesem Tab gemerkt, bis du ihn schließt.</p>
    </div>
  </main>`;
  $('#copyRu').onclick = () => {
    navigator.clipboard.writeText(auth.redirectUri());
    $('#copyRu').textContent = 'Kopiert ✓';
  };
  $('#cidForm').onsubmit = (e) => {
    e.preventDefault();
    auth.setClientId($('#cid').value);
    renderLogin();
  };
}

function renderLogin(err, showReset) {
  document.body.innerHTML = `
  <main class="onboard">
    <div class="brand big">${logo()}<span>Spotystats</span></div>
    <div class="card login">
      <h1>Deine Musik in Zahlen</h1>
      <p class="muted">Top-Songs, Künstler, Genres, Hörzeiten – und deine persönliche All-Time-High-Playlist.</p>
      <button class="btn spotify" id="loginBtn">Mit Spotify anmelden</button>
      ${err ? `<p class="error">${esc(err)}</p>` : ''}
      <button class="link" id="resetBtn">${showReset ? 'Client ID ändern' : 'Andere Client ID verwenden'}</button>
    </div>
    ${privacyCard()}
  </main>`;
  $('#loginBtn').onclick = () => auth.login();
  $('#resetBtn').onclick = () => {
    auth.logout();
    renderSetup();
  };
}

function privacyCard() {
  return `<details class="card privacy">
    <summary><b>🔒 Sicher & privat</b> – was passiert mit meinen Daten?</summary>
    <ul>
      <li><b>Kein Server, keine Datenbank, kein Tracking, keine Cookies.</b> Die App läuft komplett in deinem Browser und spricht nur direkt mit Spotify.</li>
      <li><b>Nichts wird gespeichert.</b> Deine Anmeldung und alle Daten existieren nur in diesem Tab. Tab schließen = alles weg.</li>
      <li><b>Dein Passwort sieht die App nie.</b> Du meldest dich direkt bei Spotify an (offizieller OAuth-Login mit PKCE).</li>
      <li><b>Dein Datenexport bleibt bei dir.</b> Importierte Dateien werden nur lokal gelesen, nie hochgeladen.</li>
      <li><b>Offener Quellcode</b> – jeder kann nachprüfen, was die App tut: <a href="https://github.com/ragnaykja/spotystats" target="_blank" rel="noopener">github.com/ragnaykja/spotystats</a></li>
    </ul>
    <p class="small muted">Die App fragt nur diese Rechte an:</p>
    <ul class="small muted">${auth.SCOPE_INFO.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <p class="small muted">Sie kann <b>nichts löschen</b>, nichts abspielen und sieht weder E-Mail noch Zahlungsdaten. Zugriff jederzeit widerrufen: <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noopener">spotify.com/account/apps</a></p>
  </details>`;
}

function logo() {
  return `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="url(#lg)"/><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a5c"/><stop offset="1" stop-color="#b45cff"/></linearGradient></defs><rect x="7" y="16" width="4" height="9" rx="2" fill="#fff"/><rect x="14" y="8" width="4" height="17" rx="2" fill="#fff"/><rect x="21" y="12" width="4" height="13" rx="2" fill="#fff"/></svg>`;
}

// ---------- shell & routing ----------
function renderShell() {
  const me = state.me;
  document.body.innerHTML = `
  <div class="app">
    <aside class="side">
      <div class="brand">${logo()}<span>Spotystats</span></div>
      <nav>${NAV.map(([k, l]) => `<a href="#${k}" data-route="${k}">${icon(k)}<span>${l}</span></a>`).join('')}</nav>
      <div class="me">
        ${img(me.images) ? `<img src="${esc(img(me.images))}" alt="">` : `<div class="avatar">${esc((me.display_name || '?')[0])}</div>`}
        <div><div class="me-name">${esc(me.display_name || me.id)}</div><button class="link" id="logout">Abmelden</button></div>
      </div>
    </aside>
    <main id="view" class="view"></main>
  </div>`;
  $('#logout').onclick = () => {
    auth.logout();
    state.me = null;
    state.history = null;
    history.replaceState(null, '', location.pathname);
    renderLogin();
  };
}

let routeSeq = 0;
async function route() {
  const name = location.hash.slice(1) || 'overview';
  const fn = VIEWS[name] || VIEWS.overview;
  state.timers.forEach(clearInterval);
  state.timers = [];
  $$('nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
  const view = $('#view');
  const seq = ++routeSeq;
  view.innerHTML = `<div class="loading"><div class="spinner"></div></div>`;
  view.scrollTop = 0;
  scrollTo(0, 0);
  try {
    const html = await fn.render();
    if (seq !== routeSeq) return;
    view.innerHTML = html;
    fn.mount?.(view);
  } catch (e) {
    if (seq !== routeSeq) return;
    console.error(e);
    view.innerHTML = `<div class="card error-card"><h2>Da ist was schiefgelaufen</h2><p>${esc(e.message)}</p><button class="btn" id="reloadBtn">Neu laden</button></div>`;
    $('#reloadBtn', view).onclick = () => location.reload();
  }
}

const rerender = () => route();

function rangeTabs(key) {
  return `<div class="seg" role="tablist">${RANGES.map(
    (r) =>
      `<button role="tab" aria-selected="${state.range[key] === r.id}" class="${state.range[key] === r.id ? 'on' : ''}" data-range="${r.id}" data-key="${key}">${r.label}</button>`,
  ).join('')}</div>`;
}
function bindRangeTabs(view) {
  $$('[data-range]', view).forEach(
    (b) =>
      (b.onclick = () => {
        state.range[b.dataset.key] = b.dataset.range;
        rerender();
      }),
  );
}

function movement(id, rank, compareIds) {
  if (!compareIds) return '';
  const prev = compareIds.indexOf(id);
  if (prev === -1) return `<span class="mv new" data-tip="Neu im Vergleich zum längeren Zeitraum">NEU</span>`;
  const d = prev - rank;
  if (d > 0) return `<span class="mv up" data-tip="${d} Plätze besser als im längeren Zeitraum">▲${d}</span>`;
  if (d < 0) return `<span class="mv down" data-tip="${-d} Plätze schlechter als im längeren Zeitraum">▼${-d}</span>`;
  return `<span class="mv same" data-tip="Gleicher Platz wie im längeren Zeitraum">=</span>`;
}

function trackRow(t, i, { mv = '', right } = {}) {
  return `<a class="trow" href="${esc(safeUrl(t.external_urls?.spotify))}" target="_blank" rel="noopener">
    <span class="rank">${i + 1}</span>
    <div class="thumb">${img(t.album?.images) ? `<img src="${esc(img(t.album.images))}" alt="" loading="lazy">` : ''}</div>
    <div class="meta"><div class="title">${esc(t.name)}${t.explicit ? ' <span class="e">E</span>' : ''}</div><div class="sub">${esc(artistNames(t))} · ${esc(t.album?.name)}</div></div>
    ${mv}
    <span class="right">${right ?? dur(t.duration_ms)}</span>
  </a>`;
}

function stat(value, label, sub = '') {
  return `<div class="stat"><div class="stat-v">${value}</div><div class="stat-l">${esc(label)}</div>${sub ? `<div class="stat-s">${esc(sub)}</div>` : ''}</div>`;
}

// ---------- views ----------
const VIEWS = {};

VIEWS.overview = {
  async render() {
    const [st, lt, sa, ma, la, recent, counts] = await Promise.all([
      getTop('tracks', 'short_term'),
      getTop('tracks', 'long_term'),
      getTop('artists', 'short_term'),
      getTop('artists', 'medium_term'),
      getTop('artists', 'long_term'),
      getRecent(),
      getCounts(),
    ]);
    const mt = await getTop('tracks', 'medium_term');
    const me = state.me;

    // Loyalty: how many of your current top tracks were already in your yearly top list
    const ltIds = new Set(lt.map((t) => t.id));
    const loyal = st.length ? st.filter((t) => ltIds.has(t.id)).length / st.length : null;
    // Era / decades of your yearly favourites
    const yearsList = lt.map((t) => parseInt(t.album?.release_date)).filter((y) => y > 1900);
    const avgYear = yearsList.length ? Math.round(yearsList.reduce((a, b) => a + b, 0) / yearsList.length) : null;
    const decades = {};
    for (const y of yearsList) decades[Math.floor(y / 10) * 10] = (decades[Math.floor(y / 10) * 10] || 0) + 1;
    const decadeData = Object.keys(decades)
      .sort()
      .map((d) => ({ label: `${String(d).slice(2)}er`, value: decades[d], tip: `${d}er: ${decades[d]} Songs` }));
    const explicitShare = lt.length ? lt.filter((t) => t.explicit).length / lt.length : null;
    const avgLen = lt.length ? lt.reduce((a, t) => a + t.duration_ms, 0) / lt.length : 0;
    const uniqueArtists = new Set(lt.flatMap((t) => t.artists.map((a) => a.id))).size;
    const recentMs = recent.reduce((a, r) => a + r.track.duration_ms, 0);

    const h = state.history;
    const champs = [
      { r: 'short_term', t: st[0], a: sa[0] },
      { r: 'medium_term', t: mt[0], a: ma[0] },
      { r: 'long_term', t: lt[0], a: la[0] },
    ];

    return `
    <header class="hero">
      <div class="hero-img">${img(la[0]?.images, 'large') ? `<img src="${esc(img(la[0].images, 'large'))}" alt="">` : ''}</div>
      <div class="hero-text">
        <p class="eyebrow">Hey ${esc(me.display_name || '')} 👋</p>
        <h1>Dein Jahr gehört <span class="grad">${esc(la[0]?.name || 'der Musik')}</span>.</h1>
        <p class="muted">Dein meistgehörter Künstler ${rangeOf('long_term').long}. Dein Lieblingssong: <b>${esc(lt[0]?.name || '–')}</b>.</p>
      </div>
    </header>

    <div id="nowPlaying"></div>

    <section class="stats-grid">
      ${stat(num(counts.saved), 'Gespeicherte Songs')}
      ${stat(num(counts.playlists), 'Playlists')}
      ${stat(num(counts.following), 'Gefolgte Künstler')}
      ${stat(num(uniqueArtists), 'Künstler in deinen Top-Songs', rangeOf('long_term').label)}
      ${stat(pct(loyal), 'Treue-Quote', 'Aktuelle Top-Songs, die schon in deinen Jahres-Favoriten sind')}
      ${stat(avgYear ?? '–', 'Ø Erscheinungsjahr', 'deiner Jahres-Top-Songs')}
      ${stat(dur(avgLen || 0), 'Ø Songlänge')}
      ${stat(pct(explicitShare), 'Explicit-Anteil')}
    </section>

    <section class="grid-3">
      ${champs
        .map(
          (c) => `<div class="card champ">
        <div class="champ-head">Nr. 1 · ${rangeOf(c.r).label}</div>
        <div class="champ-art">${img(c.a?.images, 'large') ? `<img src="${esc(img(c.a.images, 'large'))}" alt="">` : ''}</div>
        <div class="champ-name">${esc(c.a?.name || '–')}</div>
        <div class="champ-song">♪ ${esc(c.t?.name || '–')} <span class="muted">– ${esc(c.t ? artistNames(c.t) : '')}</span></div>
      </div>`,
        )
        .join('')}
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>Aus welcher Zeit deine Musik stammt</h2>
        <p class="muted small">Erscheinungsjahrzehnt deiner Top-Songs (${rangeOf('long_term').label})</p>
        ${decadeData.length ? barChart(decadeData, { height: 150, fmt: (v) => `${v} Songs` }) : '<p class="muted">Keine Daten</p>'}
      </div>
      <div class="card">
        <h2>Zuletzt gehört</h2>
        <p class="muted small">${recent.length} Songs · ${mins(recentMs)} Minuten</p>
        <div class="mini-list">${recent
          .slice(0, 6)
          .map(
            (r) => `<div class="mini"><div class="thumb">${img(r.track.album?.images) ? `<img src="${esc(img(r.track.album.images))}" alt="">` : ''}</div><div class="meta"><div class="title">${esc(r.track.name)}</div><div class="sub">${esc(artistNames(r.track))}</div></div><span class="right muted small">${ago(Date.parse(r.played_at))}</span></div>`,
          )
          .join('')}</div>
        <a class="link" href="#recent">Alle anzeigen →</a>
      </div>
    </section>

    <section class="card cta">
      <div>
        <h2>${h ? `${hrs(h.musicMs)} Stunden Musik seit ${new Date(h.firstTs).getFullYear()}` : 'Willst du deine echten All-Time-Zahlen?'}</h2>
        <p class="muted">${
          h
            ? `Aus deinem importierten Verlauf: ${num(h.plays)} Plays, ${num(h.uniqueTracks)} verschiedene Songs.`
            : 'Spotify liefert über die Schnittstelle nur Rankings (max. ~1 Jahr). Mit deinem Datenexport siehst du jede Minute seit Account-Start – inkl. Play-Counts.'
        }</p>
      </div>
      <a class="btn primary" href="${h ? '#history' : '#history'}">${h ? 'Zum Verlauf' : 'Verlauf importieren'}</a>
    </section>`;
  },
  mount(view) {
    const box = $('#nowPlaying', view);
    const load = async () => {
      try {
        const np = await getNowPlaying();
        const item = np?.item;
        if (!item) {
          box.innerHTML = '';
          return;
        }
        const cover = img(item.album?.images || item.images);
        const p = np.duration_ms || item.duration_ms ? (np.progress_ms / item.duration_ms) * 100 : 0;
        box.innerHTML = `<a class="card now" href="${esc(safeUrl(item.external_urls?.spotify))}" target="_blank" rel="noopener">
          <div class="thumb lg">${cover ? `<img src="${esc(cover)}" alt="">` : ''}</div>
          <div class="meta"><div class="eyebrow">${np.is_playing ? '<span class="eq"><i></i><i></i><i></i></span> Läuft gerade' : 'Pausiert'}</div>
          <div class="title">${esc(item.name)}</div><div class="sub">${esc(item.artists ? artistNames(item) : item.show?.name)}</div>
          <div class="progress"><div style="width:${p}%"></div></div></div></a>`;
      } catch {
        box.innerHTML = '';
      }
    };
    load();
    state.timers.push(setInterval(load, 15000));
  },
};

VIEWS.tracks = {
  async render() {
    const r = state.range.tracks;
    const tracks = await getTop('tracks', r);
    const cmp = NEXT_RANGE[r] ? (await getTop('tracks', NEXT_RANGE[r])).map((t) => t.id) : null;
    const totalMs = tracks.reduce((a, t) => a + t.duration_ms, 0);
    this.tracks = tracks;
    return `
    <div class="page-head">
      <div><h1>Top Songs</h1><p class="muted">Deine ${tracks.length} meistgehörten Songs ${rangeOf(r).long}${cmp ? ' · Pfeile vergleichen mit dem nächstlängeren Zeitraum' : ''}</p></div>
      ${rangeTabs('tracks')}
    </div>
    <div class="toolbar">
      <span class="muted small">${tracks.length} Songs · ${mins(totalMs)} Min. Gesamtlänge</span>
      <button class="btn ghost sm" id="savePl">Als Playlist speichern</button>
    </div>
    <div class="card list">${tracks.length ? tracks.map((t, i) => trackRow(t, i, { mv: movement(t.id, i, cmp) })).join('') : empty()}</div>`;
  },
  mount(view) {
    bindRangeTabs(view);
    $('#savePl', view).onclick = async (e) => {
      const btn = e.currentTarget;
      const r = rangeOf(state.range.tracks);
      btn.disabled = true;
      btn.textContent = 'Speichere …';
      try {
        const month = new Date().toLocaleDateString('de-DE', { month: 'short', year: 'numeric' });
        const { playlist } = await savePlaylist({
          name: `Top Songs · ${r.label} · ${month}`,
          description: `Deine meistgehörten Songs ${r.long}. Erstellt mit Spotystats.`,
          isPublic: false,
          uris: this.tracks.map((t) => t.uri),
        });
        btn.outerHTML = `<a class="btn primary sm" href="${esc(safeUrl(playlist.external_urls?.spotify))}" target="_blank" rel="noopener">In Spotify öffnen ↗</a>`;
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Erneut versuchen';
        alert(`Playlist konnte nicht erstellt werden: ${err.message}`);
      }
    };
  },
};

VIEWS.artists = {
  async render() {
    const r = state.range.artists;
    const artists = await getTop('artists', r);
    const cmp = NEXT_RANGE[r] ? (await getTop('artists', NEXT_RANGE[r])).map((a) => a.id) : null;
    return `
    <div class="page-head">
      <div><h1>Top Künstler</h1><p class="muted">Deine ${artists.length} meistgehörten Künstler ${rangeOf(r).long}</p></div>
      ${rangeTabs('artists')}
    </div>
    ${
      artists.length
        ? `<div class="artist-grid">${artists
            .map(
              (a, i) => `<a class="artist${i < 3 ? ' podium' : ''}" href="${esc(safeUrl(a.external_urls?.spotify))}" target="_blank" rel="noopener">
        <div class="artist-img">${img(a.images, 'large') ? `<img src="${esc(img(a.images, i < 3 ? 'large' : 'small'))}" alt="" loading="lazy">` : ''}<span class="badge">${i + 1}</span></div>
        <div class="artist-name">${esc(a.name)} ${movement(a.id, i, cmp)}</div>
        <div class="artist-genres">${esc((a.genres || []).slice(0, 2).join(' · '))}</div>
      </a>`,
            )
            .join('')}</div>`
        : `<div class="card">${empty()}</div>`
    }`;
  },
  mount: bindRangeTabs,
};

VIEWS.genres = {
  async render() {
    const r = state.range.genres;
    const artists = await getTop('artists', r);
    const score = new Map();
    const who = new Map();
    artists.forEach((a, i) => {
      const w = artists.length - i;
      for (const g of a.genres || []) {
        score.set(g, (score.get(g) || 0) + w);
        if (!who.has(g)) who.set(g, []);
        who.get(g).push(a.name);
      }
    });
    const total = [...score.values()].reduce((a, b) => a + b, 0);
    const list = [...score.entries()].sort((a, b) => b[1] - a[1]);
    const withGenre = artists.filter((a) => a.genres?.length).length;
    return `
    <div class="page-head">
      <div><h1>Genres</h1><p class="muted">Abgeleitet aus deinen Top-Künstlern ${rangeOf(r).long} (höher platzierte Künstler zählen mehr)</p></div>
      ${rangeTabs('genres')}
    </div>
    ${
      list.length
        ? `<section class="stats-grid">
            ${stat(num(list.length), 'Verschiedene Genres')}
            ${stat(esc(list[0][0]), 'Top-Genre')}
            ${stat(pct(list.slice(0, 5).reduce((a, [, v]) => a + v, 0) / total), 'Anteil Top 5', 'Je niedriger, desto vielfältiger')}
            ${stat(`${withGenre}/${artists.length}`, 'Künstler mit Genre-Angabe')}
          </section>
          <div class="card">${meterList(
            list.slice(0, 30).map(([g, v]) => ({ label: g, value: (v / total) * 100, sub: who.get(g).slice(0, 4).join(', ') })),
            { fmt: (v) => `${v.toFixed(1)} %` },
          )}</div>`
        : `<div class="card"><p class="muted">Spotify liefert für deine Künstler gerade keine Genre-Angaben. (Seit 2026 sind Genres bei vielen Künstlern leer.)</p></div>`
    }`;
  },
  mount: bindRangeTabs,
};

VIEWS.recent = {
  async render() {
    const recent = await getRecent();
    const hours = Array(24).fill(0);
    const artistCount = new Map();
    for (const r of recent) {
      hours[new Date(r.played_at).getHours()] += 1;
      for (const a of r.track.artists) artistCount.set(a.name, (artistCount.get(a.name) || 0) + 1);
    }
    const totalMs = recent.reduce((a, r) => a + r.track.duration_ms, 0);
    const span = recent.length ? Date.now() - Date.parse(recent.at(-1).played_at) : 0;
    const topArtists = [...artistCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    let lastDay = '';
    const rows = recent
      .map((r, i) => {
        const d = new Date(r.played_at);
        const day = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
        const head = day !== lastDay ? `<div class="day-head">${esc(day)}</div>` : '';
        lastDay = day;
        return head + trackRow(r.track, i, { right: d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) });
      })
      .join('');
    return `
    <div class="page-head"><div><h1>Zuletzt gehört</h1><p class="muted">Spotify gibt die letzten ${recent.length} Songs heraus</p></div></div>
    <section class="stats-grid">
      ${stat(num(recent.length), 'Songs')}
      ${stat(mins(totalMs), 'Minuten')}
      ${stat(span ? (span < 864e5 ? `${Math.round(span / 36e5)} Std.` : `${Math.round(span / 864e5)} Tage`) : '–', 'Zeitraum')}
      ${stat(num(artistCount.size), 'Verschiedene Künstler')}
    </section>
    <section class="grid-2">
      <div class="card"><h2>Uhrzeit</h2><p class="muted small">Songs pro Stunde (deine Zeitzone)</p>
        ${barChart(hours.map((v, h) => ({ label: HOUR_LABELS[h], value: v, tip: `${h}–${h + 1} Uhr: ${v} Songs` })), { labelEvery: 3, height: 140 })}</div>
      <div class="card"><h2>Am häufigsten</h2>${meterList(
        topArtists.map(([n, c]) => ({ label: n, value: c })),
        { fmt: (v) => `${v}×` },
      )}</div>
    </section>
    <div class="card list">${rows || empty()}</div>`;
  },
};

// ---------- All-Time-High ----------
const athState = { source: null, count: 50, sort: 'plays', name: 'All-Time High', isPublic: false, cover: true, update: true };

/** Looks for one of your own playlists with exactly this name (instead of remembering an ID). */
async function findOwnPlaylist(name) {
  let url = '/me/playlists?limit=50';
  for (let page = 0; url && page < 6; page++) {
    const r = await api(url);
    const hit = (r.items || []).find((p) => p && p.owner?.id === state.me.id && p.name === name);
    if (hit) return hit;
    url = r.next;
  }
  return null;
}

async function athCandidates() {
  const h = state.history;
  if (athState.source === 'history' && h) {
    const list = [...h.tracks].sort((a, b) => (athState.sort === 'plays' ? b.p - a.p || b.ms - a.ms : b.ms - a.ms));
    return list.slice(0, athState.count).map((t) => ({
      name: t.n,
      artist: t.a,
      uri: t.uri,
      right: athState.sort === 'plays' ? `${num(t.p)} Plays` : `${mins(t.ms)} Min.`,
      raw: t,
    }));
  }
  // API source: yearly ranking first, then fill up with the 6-month and 4-week rankings
  const [lt, mt, st] = await Promise.all([
    getTop('tracks', 'long_term'),
    getTop('tracks', 'medium_term'),
    getTop('tracks', 'short_term'),
  ]);
  const seen = new Set();
  const out = [];
  for (const [list, tag] of [[lt, 'Jahr'], [mt, '6 Mon.'], [st, '4 Wo.']]) {
    list.forEach((t, i) => {
      if (seen.has(t.id)) return;
      seen.add(t.id);
      out.push({ name: t.name, artist: artistNames(t), uri: t.uri, track: t, right: `#${i + 1} · ${tag}` });
    });
  }
  return out.slice(0, athState.count);
}

function makeCover(title, subtitle) {
  const c = document.createElement('canvas');
  c.width = c.height = 640;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 640, 640);
  grad.addColorStop(0, '#ff8a5c');
  grad.addColorStop(0.55, '#d4489b');
  grad.addColorStop(1, '#5b3cff');
  g.fillStyle = grad;
  g.fillRect(0, 0, 640, 640);
  // equalizer bars
  g.globalAlpha = 0.18;
  g.fillStyle = '#fff';
  const hs = [120, 220, 170, 300, 240, 360, 200, 280, 150, 230, 320, 180];
  hs.forEach((h, i) => g.fillRect(24 + i * 50, 640 - h, 34, h));
  g.globalAlpha = 1;
  g.fillStyle = '#fff';
  g.font = '800 104px system-ui, -apple-system, Segoe UI, sans-serif';
  g.textBaseline = 'top';
  const words = title.toUpperCase().split(' ');
  let line = '', y = 64;
  const lines = [];
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > 560 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  lines.push(line);
  for (const l of lines.slice(0, 4)) {
    g.fillText(l, 44, y);
    y += 108;
  }
  g.font = '600 30px system-ui, -apple-system, Segoe UI, sans-serif';
  g.globalAlpha = 0.9;
  g.fillText(subtitle, 46, y + 14);
  let q = 0.9, data;
  do {
    data = c.toDataURL('image/jpeg', q).split(',')[1];
    q -= 0.1;
  } while (data.length > 250_000 && q > 0.3);
  return data;
}

VIEWS.ath = {
  async render() {
    const h = state.history;
    athState.source ??= h ? 'history' : 'api';
    if (!h) athState.source = 'api';
    const items = await athCandidates();
    this.items = items;
    const counts = athState.source === 'history' ? [25, 50, 100, 200, 500] : [25, 50, 100, 150];
    if (!counts.includes(athState.count)) athState.count = 50;
    const subtitle = athState.source === 'history' ? `Seit ${new Date(h.firstTs).getFullYear()} · Top ${items.length}` : `Deine Top ${items.length}`;
    this.subtitle = subtitle;
    const ids = items.filter((i) => i.uri?.startsWith('spotify:track:')).slice(0, 50).map((i) => i.uri.split(':')[2]);
    this.covers = athState.source === 'history' ? await getTracksByIds(ids) : null;

    return `
    <div class="page-head"><div><h1>All-Time-High Playlist</h1><p class="muted">Deine meistgehörten Songs als Playlist – direkt in deinem Spotify-Account.</p></div></div>

    <section class="ath">
      <div class="card ath-config">
        <div class="field">
          <label>Datenquelle</label>
          <div class="choice">
            <button class="opt ${athState.source === 'history' ? 'on' : ''}" data-src="history" ${h ? '' : 'disabled'}>
              <b>Kompletter Verlauf</b><span>${h ? `Echte Play-Counts seit ${new Date(h.firstTs).getFullYear()}` : 'Erst Datenexport importieren'}</span></button>
            <button class="opt ${athState.source === 'api' ? 'on' : ''}" data-src="api">
              <b>Spotify-Ranking</b><span>Top-Songs der letzten ~12 Monate, aufgefüllt mit 6 Monaten & 4 Wochen</span></button>
          </div>
          ${h ? '' : `<p class="hint">Für echtes „All-Time“ seit Account-Start: <a href="#history">Verlauf importieren</a>.</p>`}
        </div>
        <div class="field-row">
          <div class="field"><label for="athCount">Anzahl Songs</label>
            <select id="athCount">${counts.map((c) => `<option ${c === athState.count ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          ${athState.source === 'history' ? `<div class="field"><label for="athSort">Sortieren nach</label>
            <select id="athSort"><option value="plays" ${athState.sort === 'plays' ? 'selected' : ''}>Anzahl Plays</option><option value="ms" ${athState.sort === 'ms' ? 'selected' : ''}>Hörminuten</option></select></div>` : ''}
        </div>
        <div class="field"><label for="athName">Name der Playlist</label><input id="athName" value="${esc(athState.name)}" maxlength="100"></div>
        <label class="check"><input type="checkbox" id="athPublic" ${athState.isPublic ? 'checked' : ''}> Öffentlich im Profil anzeigen</label>
        <label class="check"><input type="checkbox" id="athCover" ${athState.cover ? 'checked' : ''}> Eigenes Cover erzeugen</label>
        <label class="check"><input type="checkbox" id="athUpdate" ${athState.update ? 'checked' : ''}> Gibt es schon eine Playlist von dir mit diesem Namen, wird sie aktualisiert statt doppelt angelegt</label>
        <div class="cover-prev"><img id="coverImg" alt="Cover-Vorschau"></div>
        <button class="btn primary wide" id="athCreate">Playlist erstellen</button>
        <div id="athStatus" class="status" aria-live="polite"></div>
      </div>

      <div class="card list ath-list">
        <div class="list-head"><span>${items.length} Songs</span><span class="muted small">${athState.source === 'history' ? (athState.sort === 'plays' ? 'Plays ab 30 Sek.' : 'Gesamte Hörzeit') : 'Platz im Ranking'}</span></div>
        ${items
          .map((it, i) => {
            const t = it.track || (it.uri && this.covers?.get(it.uri.split(':')[2]));
            const cover = img(t?.album?.images);
            return `<div class="trow"><span class="rank">${i + 1}</span><div class="thumb">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ''}</div>
            <div class="meta"><div class="title">${esc(it.name)}</div><div class="sub">${esc(it.artist)}</div></div><span class="right">${esc(it.right)}</span></div>`;
          })
          .join('')}
      </div>
    </section>`;
  },
  mount(view) {
    const refreshCover = () => {
      const im = $('#coverImg', view);
      im.parentElement.hidden = !athState.cover;
      if (athState.cover) im.src = `data:image/jpeg;base64,${makeCover(athState.name || 'All-Time High', this.subtitle)}`;
    };
    refreshCover();
    $$('[data-src]', view).forEach((b) => (b.onclick = () => ((athState.source = b.dataset.src), rerender())));
    $('#athCount', view).onchange = (e) => ((athState.count = +e.target.value), rerender());
    const sort = $('#athSort', view);
    if (sort) sort.onchange = (e) => ((athState.sort = e.target.value), rerender());
    $('#athName', view).oninput = (e) => {
      athState.name = e.target.value;
      refreshCover();
    };
    $('#athPublic', view).onchange = (e) => (athState.isPublic = e.target.checked);
    $('#athCover', view).onchange = (e) => {
      athState.cover = e.target.checked;
      refreshCover();
    };
    $('#athUpdate', view).onchange = (e) => (athState.update = e.target.checked);

    $('#athCreate', view).onclick = async (e) => {
      const btn = e.currentTarget;
      const status = $('#athStatus', view);
      btn.disabled = true;
      try {
        // Resolve tracks without URI (basic export) via search
        const items = this.items;
        const uris = [];
        let missing = 0;
        for (const [i, it] of items.entries()) {
          if (it.uri) uris.push(it.uri);
          else {
            status.textContent = `Suche Songs in Spotify … ${i + 1}/${items.length}`;
            const u = await searchTrackUri(it.name, it.artist).catch(() => null);
            if (u) {
              uris.push(u);
              it.raw.uri = u;
            } else missing++;
          }
        }
        const unique = [...new Set(uris)];
        status.textContent = 'Erstelle Playlist …';
        const name = athState.name.trim() || 'All-Time High';
        const existing = athState.update ? await findOwnPlaylist(name).catch(() => null) : null;
        const desc =
          athState.source === 'history'
            ? `Meine ${unique.length} meistgehörten Songs seit ${new Date(state.history.firstTs).getFullYear()} (nach ${athState.sort === 'plays' ? 'Plays' : 'Hörzeit'}). Stand: ${new Date().toLocaleDateString('de-DE')}. Erstellt mit Spotystats.`
            : `Meine meistgehörten Songs laut Spotify. Stand: ${new Date().toLocaleDateString('de-DE')}. Erstellt mit Spotystats.`;
        const { playlist, coverOk } = await savePlaylist({
          name,
          description: desc,
          isPublic: athState.isPublic,
          uris: unique,
          coverBase64: athState.cover ? makeCover(name, this.subtitle) : null,
          existingId: existing?.id || null,
          onProgress: (d, t) => (status.textContent = `Füge Songs hinzu … ${d}/${t}`),
        });
        status.innerHTML = `<div class="success">✓ ${existing ? 'Aktualisiert' : 'Fertig'}! ${unique.length} Songs in „${esc(name)}“.${missing ? ` ${missing} Songs nicht gefunden.` : ''}${
          athState.cover && !coverOk ? ' (Cover konnte nicht hochgeladen werden.)' : ''
        }</div><a class="btn spotify wide" href="${esc(safeUrl(playlist.external_urls?.spotify || existing?.external_urls?.spotify))}" target="_blank" rel="noopener">In Spotify öffnen ↗</a>`;
      } catch (err) {
        status.innerHTML = `<p class="error">Fehler: ${esc(err.message)}</p>`;
      } finally {
        btn.disabled = false;
      }
    };
  },
};

// ---------- Full history ----------
VIEWS.history = {
  async render() {
    const h = state.history;
    const importer = `
      <div class="card import">
        <h2>${h ? 'Neuen Export importieren' : 'Deinen kompletten Hörverlauf importieren'}</h2>
        ${
          h
            ? ''
            : `<p class="muted">Über die Schnittstelle verrät Spotify keine Play-Counts und nichts, was älter als ~1 Jahr ist. Dein Datenexport enthält dagegen <b>jeden einzelnen Stream seit Account-Erstellung</b>.</p>
        <ol class="steps">
          <li>Öffne <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener">spotify.com/account/privacy</a>.</li>
          <li>Hake <b>„Erweiterter Streaming-Verlauf“</b> an (der normale Export geht auch, enthält aber nur 1 Jahr) und fordere die Daten an.</li>
          <li>Bestätige die E-Mail. Spotify schickt den Download meist innerhalb weniger Tage (max. 30).</li>
          <li>ZIP entpacken und hier alle JSON-Dateien (oder den ganzen Ordner) auswählen.</li>
        </ol>`
        }
        <label class="drop" id="drop">
          <input type="file" id="files" accept=".json,application/json" multiple hidden>
          <b>JSON-Dateien hier ablegen</b><span>oder klicken zum Auswählen</span>
        </label>
        <div class="row-form"><button class="btn ghost sm" id="pickDir">Ganzen Ordner wählen</button>${h ? '<button class="btn ghost sm danger" id="clearHist">Verlauf schließen</button>' : ''}</div>
        <input type="file" id="dir" webkitdirectory hidden>
        <p class="hint">🔒 Die Dateien werden nur in deinem Browser gelesen – nichts wird hochgeladen oder gespeichert. Beim Schließen oder Neuladen des Tabs ist die Auswertung wieder weg.</p>
        <div id="impStatus" class="status" aria-live="polite"></div>
      </div>`;
    if (!h) return `<div class="page-head"><div><h1>Kompletter Verlauf</h1><p class="muted">Echte All-Time-Statistiken aus deinem Spotify-Datenexport</p></div></div>${importer}`;

    const years = Object.keys(h.years).sort();
    const topIds = h.tracks.slice(0, 50).filter((t) => t.uri).map((t) => t.uri.split(':')[2]);
    const covers = await getTracksByIds(topIds);
    const sortBy = this.sortBy || 'plays';
    const tlist = [...h.tracks].sort((a, b) => (sortBy === 'plays' ? b.p - a.p || b.ms - a.ms : b.ms - a.ms)).slice(0, 100);
    const platforms = Object.entries(h.platforms).sort((a, b) => b[1] - a[1]);
    const daysNonstop = h.totalMs / 864e5;

    return `
    <div class="page-head"><div><h1>Kompletter Verlauf</h1><p class="muted">${dateFmt(h.firstTs)} – ${dateFmt(h.lastTs)} · ${h.format === 'extended' ? 'erweiterter Export' : 'Basis-Export'}</p></div></div>

    <section class="big-numbers">
      <div class="bn"><div class="bn-v grad">${hrs(h.musicMs)}</div><div class="bn-l">Stunden Musik</div><div class="bn-s">${num(h.musicMs / 6e4)} Minuten · ${daysNonstop.toFixed(1).replace('.', ',')} Tage am Stück (inkl. Podcasts)</div></div>
      <div class="bn"><div class="bn-v">${num(h.plays)}</div><div class="bn-l">Plays</div><div class="bn-s">Streams ab 30 Sekunden</div></div>
    </section>
    <section class="stats-grid">
      ${stat(num(h.uniqueTracks), 'Verschiedene Songs')}
      ${stat(num(h.uniqueArtists), 'Verschiedene Künstler')}
      ${stat(num(h.activeDays), 'Tage mit Musik')}
      ${stat(`${num(h.longestStreak)} Tage`, 'Längste Serie', 'Tage in Folge mit Musik')}
      ${stat(h.topDay ? `${hrs(h.topDay.ms)} Std.` : '–', 'Rekord-Tag', h.topDay ? dateFmt(`${h.topDay.date}T12:00`) : '')}
      ${stat(mins(h.musicMs / Math.max(h.activeDays, 1)), 'Ø Minuten pro Tag', 'an Tagen mit Musik')}
      ${h.skipRate != null ? stat(pct(h.skipRate), 'Skip-Quote') : ''}
      ${h.shuffleRate != null ? stat(pct(h.shuffleRate), 'Shuffle-Anteil') : ''}
      ${h.podcastMs ? stat(hrs(h.podcastMs), 'Stunden Podcasts') : ''}
    </section>

    <div class="card"><h2>Stunden pro Jahr</h2>
      ${barChart(years.map((y) => ({ label: y, value: h.years[y] / 36e5, tip: `${y}: ${hrs(h.years[y])} Stunden` })), { height: 170, fmt: (v) => `${num(v)} Std.` })}</div>

    <section class="grid-2">
      <div class="card"><h2>Tageszeit</h2><p class="muted small">Hörstunden nach Uhrzeit</p>
        ${barChart(h.hours.map((v, i) => ({ label: HOUR_LABELS[i], value: v / 36e5, tip: `${i}–${i + 1} Uhr: ${hrs(v)} Std.` })), { labelEvery: 3, height: 140 })}</div>
      <div class="card"><h2>Wochentag</h2><p class="muted small">Hörstunden nach Wochentag</p>
        ${barChart(h.weekdays.map((v, i) => ({ label: WEEKDAYS[i], value: v / 36e5, tip: `${WEEKDAYS[i]}: ${hrs(v)} Std.` })), { height: 140 })}</div>
    </section>

    <div class="card list">
      <div class="list-head"><h2>All-Time Top 100 Songs</h2>
        <div class="seg"><button class="${sortBy === 'plays' ? 'on' : ''}" data-sort="plays">Plays</button><button class="${sortBy === 'ms' ? 'on' : ''}" data-sort="ms">Minuten</button></div></div>
      ${tlist
        .map((t, i) => {
          const c = t.uri ? img(covers.get(t.uri.split(':')[2])?.album?.images) : '';
          return `<div class="trow"><span class="rank">${i + 1}</span><div class="thumb">${c ? `<img src="${esc(c)}" alt="" loading="lazy">` : ''}</div>
          <div class="meta"><div class="title">${esc(t.n)}</div><div class="sub">${esc(t.a)}${t.al ? ` · ${esc(t.al)}` : ''} · zuerst ${new Date(t.f).toLocaleDateString('de-DE', { month: 'short', year: 'numeric' })}</div></div>
          <span class="right"><b>${sortBy === 'plays' ? num(t.p) : mins(t.ms)}</b> <span class="muted small">${sortBy === 'plays' ? 'Plays' : 'Min.'}</span></span></div>`;
        })
        .join('')}
      <div class="list-foot"><a class="btn primary sm" href="#ath">Daraus eine Playlist machen →</a></div>
    </div>

    <section class="grid-2">
      <div class="card"><h2>All-Time Top Künstler</h2>${meterList(
        h.artists.slice(0, 25).map((a) => ({ label: a.n, value: a.ms / 36e5, sub: `${num(a.p)} Plays · ${num(a.t)} Songs · seit ${new Date(a.f).getFullYear()}` })),
        { fmt: (v) => `${num(v)} Std.` },
      )}</div>
      <div class="card"><h2>All-Time Top Alben</h2>${
        h.albums.length
          ? meterList(h.albums.slice(0, 25).map((a) => ({ label: a.n, value: a.ms / 36e5, sub: `${a.a} · ${num(a.p)} Plays` })), { fmt: (v) => `${num(v)} Std.` })
          : '<p class="muted">Nur im erweiterten Export enthalten.</p>'
      }</div>
    </section>

    <h2 class="section-title">Jahr für Jahr</h2>
    <section class="year-grid">${years
      .slice()
      .reverse()
      .map(
        (y) => `<div class="card year">
        <div class="year-head"><span class="year-y">${y}</span><span class="muted small">${hrs(h.years[y])} Std.</span></div>
        ${h.yearArtistTop[y]?.[0] ? `<div class="year-artist">★ ${esc(h.yearArtistTop[y][0].n)}</div>` : ''}
        <ol class="year-list">${(h.yearTop[y] || [])
          .slice(0, 5)
          .map((t) => `<li><span>${esc(t.n)}</span> <span class="muted">– ${esc(t.a)}</span> <span class="small muted">${t.p}×</span></li>`)
          .join('')}</ol>
      </div>`,
      )
      .join('')}</section>

    <section class="grid-2">
      ${platforms.length ? `<div class="card"><h2>Geräte</h2>${meterList(platforms.map(([n, ms]) => ({ label: n, value: ms / 36e5 })), { fmt: (v) => `${num(v)} Std.` })}</div>` : ''}
      ${h.shows?.length ? `<div class="card"><h2>Top Podcasts</h2>${meterList(h.shows.slice(0, 10).map((s) => ({ label: s.n, value: s.ms / 36e5 })), { fmt: (v) => `${num(v)} Std.` })}</div>` : ''}
    </section>
    ${importer}`;
  },
  mount(view) {
    $$('[data-sort]', view).forEach(
      (b) =>
        (b.onclick = () => {
          this.sortBy = b.dataset.sort;
          rerender();
        }),
    );
    const status = $('#impStatus', view);
    const run = async (files) => {
      try {
        status.innerHTML = '<div class="spinner sm"></div> <span id="impMsg">Lese Dateien …</span>';
        const agg = await H.importFiles(files, (m) => {
          const el = $('#impMsg', view);
          if (el) el.textContent = m;
        });
        state.history = agg;
        athState.source = 'history';
        rerender();
      } catch (e) {
        status.innerHTML = `<p class="error">${esc(e.message)}</p>`;
      }
    };
    $('#files', view).onchange = (e) => e.target.files.length && run(e.target.files);
    $('#dir', view).onchange = (e) => e.target.files.length && run(e.target.files);
    $('#pickDir', view).onclick = () => $('#dir', view).click();
    const drop = $('#drop', view);
    drop.ondragover = (e) => {
      e.preventDefault();
      drop.classList.add('over');
    };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      if (e.dataTransfer.files.length) run(e.dataTransfer.files);
    };
    const clr = $('#clearHist', view);
    if (clr)
      clr.onclick = async () => {
        state.history = null;
        athState.source = 'api';
        rerender();
      };
  },
};

function empty() {
  return `<p class="muted pad">Noch nicht genug Daten. Hör ein bisschen Musik und schau später wieder rein.</p>`;
}

main();
