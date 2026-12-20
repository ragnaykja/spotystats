import { t } from '../i18n.js';
import { getTop, savePlaylist } from '../api.js';
import { barChart, meterList } from '../charts.js';
import {
  $, esc, num, pct, mins, img, safeUrl, artistNames, rangeOf, NEXT_RANGE, state, stat, empty, movement, trackRow, rangeTabs, bindRangeTabs,
  pageHead, streamBadge, streamsOfTrack, streamsOfArtist, releaseYear, decadeData, monthFmt,
} from '../util.js';

const historyNote = () =>
  state.history
    ? ''
    : `<p class="hint">${t('Tipp: Mit deinem <a href="#history">Datenexport</a> siehst du hier zusätzlich, wie oft du jeden Song gestreamt hast.', 'Tip: import your <a href="#history">data export</a> to also see how often you streamed each song.')}</p>`;

export const tracks = {
  async render() {
    const r = state.range.tracks;
    const list = await getTop('tracks', r);
    const cmp = NEXT_RANGE[r] ? (await getTop('tracks', NEXT_RANGE[r])).map((x) => x.id) : null;
    const totalMs = list.reduce((a, x) => a + x.duration_ms, 0);
    const years = list.map(releaseYear).filter(Boolean);
    const artistTop = new Map();
    for (const tr of list) for (const a of tr.artists) artistTop.set(a.name, (artistTop.get(a.name) || 0) + 1);
    const byArtist = [...artistTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    this.list = list;
    return `
    ${pageHead(
      t('Top Songs', 'Top songs'),
      t(`Deine ${list.length} meistgehörten Songs ${rangeOf(r).long}`, `Your ${list.length} most played songs ${rangeOf(r).long}`) +
        (cmp ? t(' · Pfeile vergleichen mit dem nächstlängeren Zeitraum', ' · arrows compare with the next longer period') : ''),
      rangeTabs('tracks'),
    )}
    <div class="split">
      <div class="card list">
        <div class="list-head"><span class="muted small">${list.length} ${t('Songs', 'songs')} · ${mins(totalMs)} ${t('Min. Gesamtlänge', 'min total length')}</span>
          <button class="btn ghost sm" id="savePl">${t('Als Playlist speichern', 'Save as playlist')}</button></div>
        ${list.length ? list.map((x, i) => trackRow(x, i, { mv: movement(x.id, i, cmp), extra: streamBadge(streamsOfTrack(x.uri)) })).join('') : empty()}
      </div>
      <aside class="side-col">
        <div class="card"><h2>${t('Künstler in diesen Songs', 'Artists in these songs')}</h2>${meterList(
          byArtist.map(([n, c]) => ({ label: n, value: c })),
          { fmt: (v) => `${v} ${t('Songs', 'songs')}` },
        )}</div>
        <div class="card"><h2>${t('Erscheinungsjahrzehnt', 'Release decade')}</h2>${barChart(decadeData(years), { height: 130 })}</div>
        <div class="card"><h2>${t('Kurzinfo', 'Facts')}</h2><div class="stats-grid tight">
          ${stat(pct(list.filter((x) => x.explicit).length / (list.length || 1)), 'Explicit')}
          ${stat(num(artistTop.size), t('Künstler', 'Artists'))}
          ${stat(years.length ? Math.min(...years) : '–', t('Ältester Song', 'Oldest song'))}
          ${stat(years.length ? Math.max(...years) : '–', t('Neuester Song', 'Newest song'))}
        </div></div>
        ${historyNote()}
      </aside>
    </div>`;
  },
  mount(view) {
    bindRangeTabs(view);
    $('#savePl', view).onclick = async (e) => {
      const btn = e.currentTarget;
      const r = rangeOf(state.range.tracks);
      btn.disabled = true;
      btn.textContent = t('Speichere …', 'Saving …');
      try {
        const { playlist } = await savePlaylist({
          name: `Top ${t('Songs', 'songs')} · ${r.label} · ${monthFmt(Date.now())}`,
          description: t(`Meine meistgehörten Songs ${r.long}. Erstellt mit Spotystats.`, `My most played songs ${r.long}. Made with Spotystats.`),
          isPublic: false,
          uris: this.list.map((x) => x.uri),
        });
        btn.outerHTML = `<a class="btn primary sm" href="${esc(safeUrl(playlist.external_urls?.spotify))}" target="_blank" rel="noopener">${t('In Spotify öffnen', 'Open in Spotify')} ↗</a>`;
      } catch (err) {
        btn.disabled = false;
        btn.textContent = t('Erneut versuchen', 'Try again');
        alert(`${t('Playlist konnte nicht erstellt werden', 'Could not create playlist')}: ${err.message}`);
      }
    };
  },
};

export const artists = {
  async render() {
    const r = state.range.artists;
    const list = await getTop('artists', r);
    const cmp = NEXT_RANGE[r] ? (await getTop('artists', NEXT_RANGE[r])).map((a) => a.id) : null;
    return `
    ${pageHead(t('Top Künstler', 'Top artists'), t(`Deine ${list.length} meistgehörten Künstler ${rangeOf(r).long}`, `Your ${list.length} most played artists ${rangeOf(r).long}`), rangeTabs('artists'))}
    ${
      list.length
        ? `<div class="artist-grid">${list
            .map((a, i) => {
              const s = streamsOfArtist(a.name);
              return `<a class="artist${i < 3 ? ' podium' : ''}" href="${esc(safeUrl(a.external_urls?.spotify))}" target="_blank" rel="noopener">
        <div class="artist-img">${img(a.images) ? `<img src="${esc(img(a.images, i < 6 ? 'large' : 'small'))}" alt="" loading="lazy">` : ''}<span class="badge">${i + 1}</span></div>
        <div class="artist-name">${esc(a.name)} ${movement(a.id, i, cmp)}</div>
        <div class="artist-genres">${s ? `${num(s.p)} Streams · ` : ''}${esc((a.genres || []).slice(0, 2).join(' · '))}</div>
      </a>`;
            })
            .join('')}</div>`
        : `<div class="card">${empty()}</div>`
    }
    ${historyNote()}`;
  },
  mount: bindRangeTabs,
};

export const albums = {
  async render() {
    const r = state.range.albums;
    const list = await getTop('tracks', r);
    const map = new Map();
    list.forEach((tr, i) => {
      const al = tr.album;
      if (!al?.id) return;
      let e = map.get(al.id);
      if (!e) map.set(al.id, (e = { album: al, artist: artistNames(tr), score: 0, songs: [] }));
      e.score += list.length - i;
      e.songs.push(tr.name);
    });
    const ranked = [...map.values()].sort((a, b) => b.score - a.score);
    const types = { album: 0, single: 0, compilation: 0 };
    for (const e of ranked) types[e.album.album_type] = (types[e.album.album_type] || 0) + 1;
    return `
    ${pageHead(
      t('Top Alben', 'Top albums'),
      t(`Aus deinen Top-Songs ${rangeOf(r).long} – Alben mit mehreren und höher platzierten Songs stehen weiter oben`, `Derived from your top songs ${rangeOf(r).long} – albums with more and higher-ranked songs come first`),
      rangeTabs('albums'),
    )}
    <section class="stats-grid">
      ${stat(num(ranked.length), t('Verschiedene Alben', 'Different albums'))}
      ${stat(num(types.album || 0), t('davon Alben', 'of which albums'))}
      ${stat(num(types.single || 0), t('davon Singles/EPs', 'of which singles/EPs'))}
      ${stat(num(ranked.filter((e) => e.songs.length > 1).length), t('Alben mit 2+ Top-Songs', 'Albums with 2+ top songs'))}
    </section>
    ${
      ranked.length
        ? `<div class="album-grid">${ranked
            .map(
              (e, i) => `<a class="album" href="${esc(safeUrl(e.album.external_urls?.spotify))}" target="_blank" rel="noopener">
        <div class="album-img">${img(e.album.images, 'large') ? `<img src="${esc(img(e.album.images, i < 8 ? 'large' : 'small'))}" alt="" loading="lazy">` : ''}<span class="badge">${i + 1}</span></div>
        <div class="album-name">${esc(e.album.name)}</div>
        <div class="album-sub">${esc(e.artist)} · ${esc((e.album.release_date || '').slice(0, 4))}</div>
        <div class="album-sub">${e.songs.length} ${t(e.songs.length === 1 ? 'Top-Song' : 'Top-Songs', e.songs.length === 1 ? 'top song' : 'top songs')}</div>
      </a>`,
            )
            .join('')}</div>`
        : `<div class="card">${empty()}</div>`
    }`;
  },
  mount: bindRangeTabs,
};

export const genres = {
  async render() {
    const r = state.range.genres;
    const list = await getTop('artists', r);
    const score = new Map();
    const who = new Map();
    list.forEach((a, i) => {
      const w = list.length - i;
      for (const g of a.genres || []) {
        score.set(g, (score.get(g) || 0) + w);
        if (!who.has(g)) who.set(g, []);
        who.get(g).push(a.name);
      }
    });
    const total = [...score.values()].reduce((a, b) => a + b, 0);
    const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]);
    const withGenre = list.filter((a) => a.genres?.length).length;
    // "word" genres: pop, rock, hip hop … (split compound names)
    const words = new Map();
    for (const [g, v] of ranked) for (const w of new Set(g.split(/[\s-]+/))) if (w.length > 2) words.set(w, (words.get(w) || 0) + v);
    const wordList = [...words.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    return `
    ${pageHead(t('Genres', 'Genres'), t(`Abgeleitet aus deinen Top-Künstlern ${rangeOf(r).long} (höher platzierte Künstler zählen mehr)`, `Derived from your top artists ${rangeOf(r).long} (higher-ranked artists count more)`), rangeTabs('genres'))}
    ${
      ranked.length
        ? `<section class="stats-grid">
            ${stat(num(ranked.length), t('Verschiedene Genres', 'Different genres'))}
            ${stat(esc(ranked[0][0]), t('Top-Genre', 'Top genre'))}
            ${stat(pct(ranked.slice(0, 5).reduce((a, [, v]) => a + v, 0) / total), t('Anteil Top 5', 'Share of top 5'), t('Je niedriger, desto vielfältiger', 'The lower, the more diverse'))}
            ${stat(`${withGenre}/${list.length}`, t('Künstler mit Genre-Angabe', 'Artists with genre info'))}
          </section>
          <div class="split">
            <div class="card">${meterList(
              ranked.slice(0, 40).map(([g, v]) => ({ label: g, value: (v / total) * 100, sub: who.get(g).slice(0, 4).join(', ') })),
              { fmt: (v) => `${v.toFixed(1)} %` },
            )}</div>
            <aside class="side-col"><div class="card"><h2>${t('Grob zusammengefasst', 'Broad strokes')}</h2>
              <p class="muted small">${t('Genre-Namen in Einzelwörter zerlegt (z. B. „german hip hop“ → german, hip, hop)', 'Genre names split into words (e.g. “german hip hop” → german, hip, hop)')}</p>
              ${meterList(wordList.map(([w, v]) => ({ label: w, value: (v / total) * 100 })), { fmt: (v) => `${v.toFixed(0)} %` })}</div></aside>
          </div>`
        : `<div class="card"><p class="muted">${t('Spotify liefert für deine Künstler gerade keine Genre-Angaben. (Seit 2026 sind Genres bei vielen Künstlern leer.)', 'Spotify currently returns no genres for your artists. (Since 2026 many artists have no genres.)')}</p></div>`
    }`;
  },
  mount: bindRangeTabs,
};
