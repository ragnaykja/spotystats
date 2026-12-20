import { t } from '../i18n.js';
import { getTracksByIds } from '../api.js';
import { barChart, meterList, heatmap } from '../charts.js';
import * as H from '../history.js';
import { minutesSection } from './minutes.js';
import {
  $, $$, esc, num, num1, pct, hrs, mins, img, dateFmt, shortDate, state, stat, pageHead, rerender, HOUR_LABELS, weekdays,
} from '../util.js';

const PAGE = 50;
const tbl = {
  tracks: { q: '', sort: 'p', dir: -1, page: 0 },
  artists: { q: '', sort: 'p', dir: -1, page: 0 },
};

const platformLabel = (k) =>
  ({ unknown: t('Unbekannt', 'Unknown'), speaker: t('Lautsprecher / TV / Auto', 'Speaker / TV / car'), other: t('Sonstige', 'Other') })[k] || k;

function importer(h) {
  return `<div class="card import">
    <h2>${h ? t('Anderen Export laden', 'Load another export') : t('Deinen kompletten Hörverlauf laden', 'Load your complete listening history')}</h2>
    ${
      h
        ? ''
        : `<p class="muted">${t(
            'Über die Schnittstelle verrät Spotify nicht, <b>wie oft</b> du einen Song gehört hast, und nichts, was älter als ca. 1 Jahr ist. Dein Datenexport enthält dagegen <b>jeden einzelnen Stream seit Account-Erstellung</b> – damit gibt es hier echte Stream-Zahlen.',
            'Spotify’s API doesn’t reveal <b>how often</b> you played a song, nor anything older than about a year. Your data export contains <b>every single stream since you created your account</b> – that’s where the real stream counts come from.',
          )}</p>
    <ol class="steps">
      <li>${t('Öffne', 'Open')} <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener">spotify.com/account/privacy</a>.</li>
      <li>${t('Hake <b>„Erweiterter Streaming-Verlauf“</b> an (der normale Export geht auch, enthält aber nur 1 Jahr) und fordere die Daten an.', 'Tick <b>“Extended streaming history”</b> (the basic export works too but only covers one year) and request your data.')}</li>
      <li>${t('Bestätige die E-Mail. Spotify schickt den Download meist innerhalb weniger Tage (max. 30).', 'Confirm the e-mail. Spotify usually sends the download within a few days (max. 30).')}</li>
      <li>${t('ZIP entpacken und hier alle JSON-Dateien (oder den ganzen Ordner) auswählen.', 'Unzip it and select all JSON files (or the whole folder) here.')}</li>
    </ol>`
    }
    <label class="drop" id="drop">
      <input type="file" id="files" accept=".json,application/json" multiple hidden>
      <b>${t('JSON-Dateien hier ablegen', 'Drop JSON files here')}</b><span>${t('oder klicken zum Auswählen', 'or click to choose')}</span>
    </label>
    <div class="row-form"><button class="btn ghost sm" id="pickDir">${t('Ganzen Ordner wählen', 'Choose whole folder')}</button>${h ? `<button class="btn ghost sm danger" id="clearHist">${t('Verlauf schließen', 'Close history')}</button>` : ''}</div>
    <input type="file" id="dir" webkitdirectory hidden>
    <p class="hint">🔒 ${t('Die Dateien werden nur in deinem Browser gelesen – nichts wird hochgeladen oder gespeichert. Beim Schließen oder Neuladen des Tabs ist die Auswertung wieder weg.', 'Files are only read inside your browser – nothing is uploaded or stored. Closing or reloading the tab discards the analysis.')}</p>
    <div id="impStatus" class="status" aria-live="polite"></div>
  </div>`;
}

function trackTableRows(h) {
  const s = tbl.tracks;
  const q = s.q.trim().toLowerCase();
  let list = q ? h.tracks.filter((x) => x.n.toLowerCase().includes(q) || x.a.toLowerCase().includes(q) || (x.al || '').toLowerCase().includes(q)) : h.tracks;
  list = [...list].sort((a, b) => (a[s.sort] - b[s.sort]) * s.dir || b.p - a.p);
  const rankOf = new Map(h.tracks.map((x, i) => [x, i + 1]));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  s.page = Math.min(s.page, pages - 1);
  const slice = list.slice(s.page * PAGE, s.page * PAGE + PAGE);
  const rows = slice
    .map(
      (x) => `<tr>
      <td class="num muted">${rankOf.get(x)}</td>
      <td><div class="cell-track"><div class="thumb sm" data-uri="${esc(x.uri || '')}"></div><div class="meta"><div class="title">${esc(x.n)}</div><div class="sub">${esc(x.a)}${x.al ? ` · ${esc(x.al)}` : ''}</div></div></div></td>
      <td class="num"><b>${num(x.p)}</b></td>
      <td class="num hide-sm">${num(x.s)}</td>
      <td class="num">${mins(x.ms)}</td>
      <td class="num hide-sm">${h.format === 'extended' ? num(x.sk) : '–'}</td>
      <td class="num hide-sm">${shortDate(x.f)}</td>
      <td class="num hide-sm">${shortDate(x.l)}</td>
    </tr>`,
    )
    .join('');
  return { rows, total: list.length, pages, slice };
}

function artistTableRows(h) {
  const s = tbl.artists;
  const q = s.q.trim().toLowerCase();
  let list = q ? h.artists.filter((x) => x.n.toLowerCase().includes(q)) : h.artists;
  list = [...list].sort((a, b) => (a[s.sort] - b[s.sort]) * s.dir || b.p - a.p);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  s.page = Math.min(s.page, pages - 1);
  const rows = list
    .slice(s.page * PAGE, s.page * PAGE + PAGE)
    .map(
      (x, i) => `<tr>
      <td class="num muted">${s.page * PAGE + i + 1}</td>
      <td><div class="title">${esc(x.n)}</div></td>
      <td class="num"><b>${num(x.p)}</b></td>
      <td class="num">${hrs(x.ms)} ${t('Std.', 'h')}</td>
      <td class="num">${num(x.t)}</td>
      <td class="num hide-sm">${shortDate(x.f)}</td>
    </tr>`,
    )
    .join('');
  return { rows, total: list.length, pages };
}

const th = (kind, key, label, cls = '') => {
  const s = tbl[kind];
  const on = s.sort === key;
  return `<th class="${cls}"><button class="sort${on ? ' on' : ''}" data-kind="${kind}" data-sort="${key}">${label}${on ? (s.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`;
};

function trackTable(h) {
  return `<div class="card">
    <div class="list-head"><h2>${t('Alle Songs mit Stream-Zahlen', 'All songs with stream counts')}</h2>
      <input class="search" id="qTracks" type="search" placeholder="${t('Song, Künstler oder Album suchen …', 'Search song, artist or album …')}" value="${esc(tbl.tracks.q)}"></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th class="num">#</th><th>${t('Song', 'Song')}</th>
        ${th('tracks', 'p', 'Streams', 'num')}${th('tracks', 's', t('Alle Wiedergaben', 'All plays'), 'num hide-sm')}${th('tracks', 'ms', t('Minuten', 'Minutes'), 'num')}${th('tracks', 'sk', 'Skips', 'num hide-sm')}${th('tracks', 'f', t('Zuerst', 'First'), 'num hide-sm')}${th('tracks', 'l', t('Zuletzt', 'Last'), 'num hide-sm')}</tr></thead>
      <tbody id="tbTracks"></tbody></table></div>
    <div class="pager" id="pgTracks"></div>
    <p class="hint">${t('Streams = Wiedergaben ab 30 Sekunden (so zählt auch Spotify). „Alle Wiedergaben“ zählt auch kürzere Anspielungen.', 'Streams = plays of 30 seconds or more (the way Spotify counts). “All plays” also includes shorter ones.')}</p>
  </div>`;
}

function artistTable() {
  return `<div class="card">
    <div class="list-head"><h2>${t('Alle Künstler', 'All artists')}</h2>
      <input class="search" id="qArtists" type="search" placeholder="${t('Künstler suchen …', 'Search artist …')}" value="${esc(tbl.artists.q)}"></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th class="num">#</th><th>${t('Künstler', 'Artist')}</th>${th('artists', 'p', 'Streams', 'num')}${th('artists', 'ms', t('Hörzeit', 'Time'), 'num')}${th('artists', 't', t('Songs', 'Songs'), 'num')}${th('artists', 'f', t('Seit', 'Since'), 'num hide-sm')}</tr></thead>
      <tbody id="tbArtists"></tbody></table></div>
    <div class="pager" id="pgArtists"></div>
  </div>`;
}

function pager(kind, pages, total) {
  const s = tbl[kind];
  return `<span class="muted small">${num(total)} ${t('Einträge', 'entries')} · ${t('Seite', 'page')} ${s.page + 1}/${pages}</span>
    <div><button class="btn ghost sm" data-pg="${kind}" data-d="-1" ${s.page === 0 ? 'disabled' : ''}>←</button>
    <button class="btn ghost sm" data-pg="${kind}" data-d="1" ${s.page >= pages - 1 ? 'disabled' : ''}>→</button></div>`;
}

export const history = {
  async render() {
    const h = state.history;
    if (!h)
      return `${pageHead(t('Streaming-Verlauf', 'Streaming history'), t('Echte Stream-Zahlen und All-Time-Statistiken aus deinem Spotify-Datenexport', 'Real stream counts and all-time statistics from your Spotify data export'))}${importer(null)}`;

    const years = Object.keys(h.years).sort();
    const lastYear = new Date(h.lastTs).getFullYear();
    if (!h.years[this.year]) this.year = lastYear;
    const monthKeys = Object.keys(h.months).sort();
    const wd = weekdays();
    const platforms = Object.entries(h.platforms).sort((a, b) => b[1] - a[1]);
    const ext = h.format === 'extended';

    return `
    ${pageHead(t('Streaming-Verlauf', 'Streaming history'), `${dateFmt(h.firstTs)} – ${dateFmt(h.lastTs)} · ${ext ? t('erweiterter Export', 'extended export') : t('Basis-Export', 'basic export')}`)}

    ${minutesSection(h, this.year, { yearTabs: true })}

    <section class="big-numbers">
      <div class="bn"><div class="bn-v grad">${hrs(h.musicMs)}</div><div class="bn-l">${t('Stunden Musik', 'hours of music')}</div><div class="bn-s">${num(h.musicMs / 6e4)} ${t('Minuten', 'minutes')} · ${num1(h.musicMs / 864e5)} ${t('Tage am Stück', 'days non-stop')}</div></div>
      <div class="bn"><div class="bn-v">${num(h.plays)}</div><div class="bn-l">Streams</div><div class="bn-s">${t('Wiedergaben ab 30 Sekunden', 'plays of 30 seconds or more')}</div></div>
      <div class="bn"><div class="bn-v">${num(h.uniqueTracks)}</div><div class="bn-l">${t('verschiedene Songs', 'different songs')}</div><div class="bn-s">${t('von', 'by')} ${num(h.uniqueArtists)} ${t('Künstlern', 'artists')}</div></div>
    </section>
    <section class="stats-grid">
      ${stat(num(h.activeDays), t('Tage mit Musik', 'Days with music'))}
      ${stat(`${num(h.longestStreak)} ${t('Tage', 'days')}`, t('Längste Serie', 'Longest streak'), t('Tage in Folge mit Musik', 'consecutive days with music'))}
      ${stat(h.topDay ? `${num1(h.topDay.ms / 36e5)} ${t('Std.', 'h')}` : '–', t('Rekord-Tag', 'Record day'), h.topDay ? dateFmt(`${h.topDay.date}T12:00`) : '')}
      ${stat(mins(h.musicMs / Math.max(h.activeDays, 1)), t('Ø Minuten pro Tag', 'Avg. minutes per day'), t('an Tagen mit Musik', 'on days with music'))}
      ${stat(num1(h.plays / Math.max(h.uniqueTracks, 1)), t('Ø Streams pro Song', 'Avg. streams per song'))}
      ${stat(num(h.onceOnly), t('Nur einmal gehört', 'Played only once'), t('Songs mit genau einer Wiedergabe', 'songs with exactly one play'))}
      ${h.skipRate != null ? stat(pct(h.skipRate), t('Skip-Quote', 'Skip rate')) : ''}
      ${h.shuffleRate != null ? stat(pct(h.shuffleRate), t('Shuffle-Anteil', 'Shuffle share')) : ''}
      ${h.podcastMs ? stat(hrs(h.podcastMs), t('Stunden Podcasts', 'Hours of podcasts')) : ''}
    </section>

    <section class="grid-2">
      <div class="card"><h2>${t('Stunden pro Jahr', 'Hours per year')}</h2>
        ${barChart(years.map((y) => ({ label: y, value: h.years[y] / 36e5, tip: `${y}: ${hrs(h.years[y])} ${t('Stunden', 'hours')}` })), { height: 170, fmt: (v) => `${num(v)} h` })}</div>
      <div class="card"><h2>${t('Streams pro Jahr', 'Streams per year')}</h2>
        ${barChart(years.map((y) => ({ label: y, value: h.yearPlays[y] || 0, tip: `${y}: ${num(h.yearPlays[y] || 0)} Streams` })), { height: 170, fmt: num })}</div>
    </section>

    <div class="card"><h2>${t('Minuten pro Monat – seit Beginn', 'Minutes per month – all time')}</h2><p class="muted small">${t('Jeder Balken ist ein Monat', 'Each bar is one month')}</p>
      ${barChart(
        monthKeys.map((k) => ({ label: k.endsWith('-01') ? k.slice(0, 4) : '', value: h.months[k] / 6e4, tip: `${new Date(`${k}-15`).toLocaleDateString(t('de-DE', 'en-GB'), { month: 'long', year: 'numeric' })}: ${num(h.months[k] / 6e4)} ${t('Minuten', 'minutes')}` })),
        { height: 170 },
      )}</div>

    <section class="grid-2">
      <div class="card"><h2>${t('Wann du Musik hörst', 'When you listen')}</h2><p class="muted small">${t('Hörstunden nach Wochentag und Uhrzeit (deine Zeitzone)', 'Listening hours by weekday and hour (your time zone)')}</p>
        ${heatmap(h.heat, { rowLabels: wd, colLabels: HOUR_LABELS, tip: (r, c, v) => `${wd[r]} ${c}–${c + 1} ${t('Uhr', 'h')}: ${num1(v / 36e5)} h` })}</div>
      <div class="card"><h2>${t('Entdeckungen pro Jahr', 'Discoveries per year')}</h2><p class="muted small">${t('Künstler, die du in dem Jahr zum ersten Mal gehört hast', 'Artists you heard for the first time that year')}</p>
        ${barChart(Object.keys(h.discoveredArtists).sort().map((y) => ({ label: y, value: h.discoveredArtists[y], tip: `${y}: ${num(h.discoveredArtists[y])} ${t('neue Künstler', 'new artists')}` })), { height: 150 })}</div>
    </section>

    ${trackTable(h)}

    <section class="grid-2">
      ${artistTable()}
      <div class="card"><h2>${t('Top Alben', 'Top albums')}</h2>${
        h.albums.length
          ? meterList(h.albums.slice(0, 20).map((a) => ({ label: a.n, value: a.p, sub: `${a.a} · ${hrs(a.ms)} h` })), { fmt: (v) => `${num(v)} Streams` })
          : `<p class="muted">${t('Nur im erweiterten Export enthalten.', 'Only included in the extended export.')}</p>`
      }</div>
    </section>

    <h2 class="section-title">${t('Jahr für Jahr', 'Year by year')}</h2>
    <section class="year-grid">${years
      .slice()
      .reverse()
      .map(
        (y) => `<div class="card year">
        <div class="year-head"><span class="year-y">${y}</span><span class="muted small">${hrs(h.years[y])} h · ${num(h.yearPlays[y] || 0)} Streams</span></div>
        ${h.yearArtistTop[y]?.[0] ? `<div class="year-artist">★ ${esc(h.yearArtistTop[y][0].n)}</div>` : ''}
        <ol class="year-list">${(h.yearTop[y] || [])
          .slice(0, 5)
          .map((x) => `<li><span>${esc(x.n)}</span> <span class="muted">– ${esc(x.a)}</span> <span class="small muted">${num(x.p)}×</span></li>`)
          .join('')}</ol>
      </div>`,
      )
      .join('')}</section>

    <section class="grid-2">
      ${platforms.length ? `<div class="card"><h2>${t('Geräte', 'Devices')}</h2>${meterList(platforms.map(([n, ms]) => ({ label: platformLabel(n), value: ms / 36e5 })), { fmt: (v) => `${num(v)} h` })}</div>` : ''}
      ${h.shows?.length ? `<div class="card"><h2>${t('Top Podcasts', 'Top podcasts')}</h2>${meterList(h.shows.slice(0, 10).map((s) => ({ label: s.n, value: s.ms / 36e5 })), { fmt: (v) => `${num(v)} h` })}</div>` : ''}
    </section>
    ${importer(h)}`;
  },

  mount(view) {
    const h = state.history;
    $$('[data-year]', view).forEach(
      (b) =>
        (b.onclick = () => {
          this.year = +b.dataset.year;
          rerender();
        }),
    );
    if (h) {
      const draw = (kind) => {
        if (kind === 'tracks') {
          const r = trackTableRows(h);
          $('#tbTracks', view).innerHTML = r.rows;
          $('#pgTracks', view).innerHTML = pager('tracks', r.pages, r.total);
          loadCovers(view, r.slice);
        } else {
          const r = artistTableRows(h);
          $('#tbArtists', view).innerHTML = r.rows;
          $('#pgArtists', view).innerHTML = pager('artists', r.pages, r.total);
        }
      };
      draw('tracks');
      draw('artists');
      let timer;
      const onSearch = (kind) => (e) => {
        tbl[kind].q = e.target.value;
        tbl[kind].page = 0;
        clearTimeout(timer);
        timer = setTimeout(() => draw(kind), 150);
      };
      $('#qTracks', view).oninput = onSearch('tracks');
      $('#qArtists', view).oninput = onSearch('artists');
      view.addEventListener('click', (e) => {
        const sb = e.target.closest('button.sort');
        if (sb) {
          const s = tbl[sb.dataset.kind];
          if (s.sort === sb.dataset.sort) s.dir *= -1;
          else {
            s.sort = sb.dataset.sort;
            s.dir = -1;
          }
          s.page = 0;
          // update header arrows
          $$(`button.sort[data-kind="${sb.dataset.kind}"]`, view).forEach((b) => {
            const on = b.dataset.sort === s.sort;
            b.classList.toggle('on', on);
            b.textContent = b.textContent.replace(/ [↓↑]$/, '') + (on ? (s.dir < 0 ? ' ↓' : ' ↑') : '');
          });
          draw(sb.dataset.kind);
        }
        const pb = e.target.closest('[data-pg]');
        if (pb) {
          tbl[pb.dataset.pg].page += +pb.dataset.d;
          draw(pb.dataset.pg);
        }
      });
    }

    // importer
    const status = $('#impStatus', view);
    const run = async (files) => {
      try {
        status.innerHTML = `<div class="spinner sm"></div> <span id="impMsg">${t('Lese Dateien …', 'Reading files …')}</span>`;
        const agg = await H.importFiles(files, (m) => {
          const el = $('#impMsg', view);
          if (el) el.textContent = m;
        });
        state.history = H.withIndex(agg);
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
      clr.onclick = () => {
        state.history = null;
        rerender();
      };
  },
};

async function loadCovers(view, slice) {
  const ids = slice.filter((x) => x.uri?.startsWith('spotify:track:')).map((x) => x.uri.split(':')[2]);
  if (!ids.length) return;
  const map = await getTracksByIds(ids);
  for (const el of $$('.thumb[data-uri]', view)) {
    const id = el.dataset.uri.split(':')[2];
    const src = img(map.get(id)?.album?.images);
    if (src && !el.firstChild) el.innerHTML = `<img src="${esc(src)}" alt="" loading="lazy">`;
  }
}
