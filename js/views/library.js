import { t } from '../i18n.js';
import { getAllSaved, getAllPlaylists, playlistSize } from '../api.js';
import { barChart, meterList } from '../charts.js';
import {
  $, esc, num, pct, hrs, img, safeUrl, state, stat, pageHead, releaseYear, decadeData, lengthBuckets, dateFmt, countBy, streamsOfTrack,
} from '../util.js';

export const library = {
  async render() {
    // Loading can take a moment for big libraries → render progress first, fill in mount()
    return `${pageHead(t('Bibliothek', 'Library'), t('Deine gespeicherten Songs („Lieblingssongs“) und Playlists', 'Your saved songs (“Liked Songs”) and playlists'))}
      <div id="libBody"><div class="card loading-card"><div class="spinner"></div><p class="muted" id="libProg">${t('Lade deine Bibliothek …', 'Loading your library …')}</p></div></div>`;
  },
  async mount(view) {
    const body = $('#libBody', view);
    try {
      const [saved, pls] = await Promise.all([
        getAllSaved((n, total) => {
          const p = $('#libProg', view);
          if (p) p.textContent = `${t('Lade deine Bibliothek …', 'Loading your library …')} ${num(n)} / ${num(total)}`;
        }),
        getAllPlaylists(),
      ]);
      if (!body.isConnected) return;
      body.innerHTML = renderLibrary(saved, pls);
    } catch (e) {
      body.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p></div>`;
    }
  },
};

function renderLibrary(saved, pls) {
  const items = saved.items;
  const tracks = items.map((i) => i.track);
  const added = items.map((i) => Date.parse(i.added_at)).filter(Boolean);
  const totalMs = tracks.reduce((a, x) => a + (x.duration_ms || 0), 0);
  const years = tracks.map(releaseYear).filter(Boolean);
  const artistsTop = countBy(tracks.flatMap((x) => x.artists.map((a) => a.name)), (n) => n);
  const albumsTop = countBy(tracks, (x) => (x.album?.id ? `${x.album.name}\u0000${x.artists[0]?.name || ''}` : null));
  const addedYears = countBy(added, (ts) => new Date(ts).getFullYear()).sort((a, b) => a[0] - b[0]);
  // last 24 months
  const now = new Date();
  const months = [];
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString(t('de-DE', 'en-GB'), { month: 'short' }), full: d.toLocaleDateString(t('de-DE', 'en-GB'), { month: 'long', year: 'numeric' }), value: 0 });
  }
  const mIndex = new Map(months.map((m, i) => [m.key, i]));
  for (const ts of added) {
    const d = new Date(ts);
    const i = mIndex.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (i !== undefined) months[i].value++;
  }
  const explicit = tracks.length ? tracks.filter((x) => x.explicit).length / tracks.length : null;
  const oldestAdded = items.at(-1);
  const newestAdded = items[0];
  const avgYear = years.length ? Math.round(years.reduce((a, b) => a + b, 0) / years.length) : null;
  const truncated = saved.total > items.length;

  const own = pls.items.filter((p) => p.owner?.id === state.me.id);
  const foreign = pls.items.length - own.length;
  const pub = own.filter((p) => p.public).length;
  const collab = pls.items.filter((p) => p.collaborative).length;
  const ownTracks = own.reduce((a, p) => a + playlistSize(p), 0);
  const biggest = [...own].sort((a, b) => playlistSize(b) - playlistSize(a)).slice(0, 15);
  const withStreams = state.history ? tracks.filter((x) => streamsOfTrack(x.uri)).length : null;
  const neverStreamed = state.history ? tracks.filter((x) => !streamsOfTrack(x.uri)) : null;

  return `
  <section class="stats-grid">
    ${stat(num(saved.total), t('Gespeicherte Songs', 'Saved songs'))}
    ${stat(hrs(totalMs), t('Stunden Laufzeit', 'Hours of playtime'), t('alle gespeicherten Songs am Stück', 'all saved songs back to back'))}
    ${stat(num(artistsTop.length), t('Verschiedene Künstler', 'Different artists'))}
    ${stat(num(albumsTop.length), t('Verschiedene Alben', 'Different albums'))}
    ${stat(avgYear ?? '–', t('Ø Erscheinungsjahr', 'Avg. release year'))}
    ${stat(pct(explicit), t('Explicit-Anteil', 'Explicit share'))}
    ${stat(oldestAdded ? dateFmt(oldestAdded.added_at) : '–', t('Erster gespeicherter Song', 'First saved song'), oldestAdded?.track.name || '')}
    ${stat(newestAdded ? dateFmt(newestAdded.added_at) : '–', t('Zuletzt gespeichert', 'Last saved'), newestAdded?.track.name || '')}
    ${withStreams != null ? stat(pct(withStreams / (tracks.length || 1)), t('Schon mal gestreamt', 'Ever streamed'), t('laut deinem Datenexport', 'according to your data export')) : ''}
  </section>
  ${truncated ? `<p class="hint">${t(`Ausgewertet wurden die neuesten ${num(items.length)} von ${num(saved.total)} Songs.`, `Analysed the newest ${num(items.length)} of ${num(saved.total)} songs.`)}</p>` : ''}

  <section class="grid-2">
    <div class="card"><h2>${t('Gespeicherte Songs pro Jahr', 'Songs saved per year')}</h2>
      ${barChart(addedYears.map(([y, c]) => ({ label: String(y), value: c, tip: `${y}: ${num(c)} ${t('Songs gespeichert', 'songs saved')}` })), { height: 160 })}</div>
    <div class="card"><h2>${t('Die letzten 24 Monate', 'The last 24 months')}</h2>
      ${barChart(months.map((m) => ({ label: m.label, value: m.value, tip: `${m.full}: ${num(m.value)} ${t('Songs gespeichert', 'songs saved')}` })), { height: 160, labelEvery: 3 })}</div>
    <div class="card"><h2>${t('Aus welcher Zeit deine Bibliothek stammt', 'When your library was released')}</h2>
      ${barChart(decadeData(years), { height: 160 })}</div>
    <div class="card"><h2>${t('Songlängen', 'Song lengths')}</h2><p class="muted small">${t('in Minuten', 'in minutes')}</p>
      ${barChart(lengthBuckets(tracks.map((x) => x.duration_ms)), { height: 140 })}</div>
  </section>

  <section class="grid-2">
    <div class="card"><h2>${t('Meiste Songs in deiner Bibliothek', 'Most songs in your library')}</h2>${meterList(
      artistsTop.slice(0, 20).map(([n, c]) => ({ label: n, value: c })),
      { fmt: (v) => `${num(v)} ${t('Songs', 'songs')}` },
    )}</div>
    <div class="card"><h2>${t('Alben mit den meisten gespeicherten Songs', 'Albums with the most saved songs')}</h2>${meterList(
      albumsTop.slice(0, 20).map(([k, c]) => {
        const [name, artist] = k.split('\u0000');
        return { label: name, sub: artist, value: c };
      }),
      { fmt: (v) => `${num(v)} ${t('Songs', 'songs')}` },
    )}</div>
  </section>

  <h2 class="section-title">${t('Playlists', 'Playlists')}</h2>
  <section class="stats-grid">
    ${stat(num(pls.total), t('Playlists in deiner Bibliothek', 'Playlists in your library'))}
    ${stat(num(own.length), t('Selbst erstellt', 'Created by you'))}
    ${stat(num(foreign), t('Von anderen gefolgt', 'Followed from others'))}
    ${stat(num(pub), t('Davon öffentlich', 'Of which public'))}
    ${stat(num(collab), t('Gemeinsame Playlists', 'Collaborative'))}
    ${stat(num(ownTracks), t('Songs in deinen Playlists', 'Songs in your playlists'))}
  </section>
  <section class="grid-2">
    <div class="card"><h2>${t('Deine größten Playlists', 'Your biggest playlists')}</h2>${meterList(
      biggest.map((p) => ({ label: p.name, value: playlistSize(p), img: img(p.images) })),
      { fmt: (v) => `${num(v)} ${t('Songs', 'songs')}` },
    )}</div>
    ${
      neverStreamed
        ? `<div class="card"><h2>${t('Gespeichert, aber nie gestreamt', 'Saved but never streamed')}</h2><p class="muted small">${t(`${num(neverStreamed.length)} Songs laut deinem Datenexport`, `${num(neverStreamed.length)} songs according to your data export`)}</p>
          <div class="mini-list">${neverStreamed
            .slice(0, 12)
            .map((x) => `<a class="mini" href="${esc(safeUrl(x.external_urls?.spotify))}" target="_blank" rel="noopener"><div class="thumb">${img(x.album?.images) ? `<img src="${esc(img(x.album.images))}" alt="" loading="lazy">` : ''}</div><div class="meta"><div class="title">${esc(x.name)}</div><div class="sub">${esc(x.artists.map((a) => a.name).join(', '))}</div></div></a>`)
            .join('')}</div></div>`
        : `<div class="card"><h2>${t('Mehr Zahlen?', 'More numbers?')}</h2><p class="muted">${t('Mit deinem <a href="#history">Datenexport</a> siehst du, welche gespeicherten Songs du wirklich hörst – und welche nie.', 'With your <a href="#history">data export</a> you can see which saved songs you actually play – and which you never do.')}</p></div>`
    }
  </section>`;
}
