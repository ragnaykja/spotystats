import { t } from '../i18n.js';
import { getTop, getRecent, getNowPlaying, getCounts } from '../api.js';
import { barChart } from '../charts.js';
import {
  $, esc, num, pct, mins, hrs, dur, img, safeUrl, artistNames, ago, rangeOf, state, stat, releaseYear, decadeData, lengthBuckets, streamBadge, streamsOfTrack,
} from '../util.js';

export const overview = {
  async render() {
    const [st, mt, lt, sa, ma, la, recent, counts] = await Promise.all([
      getTop('tracks', 'short_term'),
      getTop('tracks', 'medium_term'),
      getTop('tracks', 'long_term'),
      getTop('artists', 'short_term'),
      getTop('artists', 'medium_term'),
      getTop('artists', 'long_term'),
      getRecent(),
      getCounts(),
    ]);
    const me = state.me;
    const ltIds = new Set(lt.map((x) => x.id));
    const mtIds = new Set(mt.map((x) => x.id));
    const loyal = st.length ? st.filter((x) => ltIds.has(x.id)).length / st.length : null;
    const evergreen = st.filter((x) => ltIds.has(x.id) && mtIds.has(x.id)).length;
    const years = lt.map(releaseYear).filter(Boolean);
    const avgYear = years.length ? Math.round(years.reduce((a, b) => a + b, 0) / years.length) : null;
    const thisYear = new Date().getFullYear();
    const fresh = years.length ? years.filter((y) => y >= thisYear - 1).length / years.length : null;
    const explicitShare = lt.length ? lt.filter((x) => x.explicit).length / lt.length : null;
    const avgLen = lt.length ? lt.reduce((a, x) => a + x.duration_ms, 0) / lt.length : 0;
    const artistCounts = new Map();
    for (const tr of lt) for (const a of tr.artists) artistCounts.set(a.id, (artistCounts.get(a.id) || 0) + 1);
    const uniqueArtists = artistCounts.size;
    const top5share = lt.length
      ? [...artistCounts.values()].sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0) / lt.length
      : null;
    const recentMs = recent.reduce((a, r) => a + r.track.duration_ms, 0);
    const h = state.history;
    const champs = [
      { r: 'short_term', tr: st[0], a: sa[0] },
      { r: 'medium_term', tr: mt[0], a: ma[0] },
      { r: 'long_term', tr: lt[0], a: la[0] },
    ];

    return `
    <header class="hero">
      <div class="hero-img">${img(la[0]?.images, 'large') ? `<img src="${esc(img(la[0].images, 'large'))}" alt="">` : ''}</div>
      <div class="hero-text">
        <p class="eyebrow">${t('Hey', 'Hey')} ${esc(me.display_name || '')} 👋</p>
        <h1>${t('Dein Jahr gehört', 'Your year belongs to')} <span class="grad">${esc(la[0]?.name || t('der Musik', 'music'))}</span>.</h1>
        <p class="muted">${t('Dein meistgehörter Künstler des letzten Jahres. Dein Lieblingssong:', 'Your most played artist of the last year. Your favourite song:')} <b>${esc(lt[0]?.name || '–')}</b>.</p>
      </div>
    </header>

    <div id="nowPlaying"></div>

    <section class="stats-grid">
      ${stat(num(counts.saved), t('Gespeicherte Songs', 'Saved songs'))}
      ${stat(num(counts.playlists), t('Playlists', 'Playlists'))}
      ${stat(num(counts.following), t('Gefolgte Künstler', 'Followed artists'))}
      ${stat(num(uniqueArtists), t('Künstler in deinen Top-Songs', 'Artists in your top songs'), rangeOf('long_term').label)}
      ${stat(pct(top5share), t('Anteil deiner Top-5-Künstler', 'Share of your top 5 artists'), t('an deinen Jahres-Top-Songs', 'in your yearly top songs'))}
      ${stat(pct(loyal), t('Treue-Quote', 'Loyalty'), t('Aktuelle Top-Songs, die auch Jahres-Favoriten sind', 'Current top songs that are also yearly favourites'))}
      ${stat(num(evergreen), t('Dauerbrenner', 'Evergreens'), t('in allen drei Zeiträumen in den Top-Songs', 'in your top songs in all three periods'))}
      ${stat(avgYear ?? '–', t('Ø Erscheinungsjahr', 'Avg. release year'), t('deiner Jahres-Top-Songs', 'of your yearly top songs'))}
      ${stat(pct(fresh), t('Brandneu', 'Brand new'), t(`Jahres-Top-Songs von ${thisYear - 1}/${thisYear}`, `yearly top songs from ${thisYear - 1}/${thisYear}`))}
      ${stat(dur(avgLen || 0), t('Ø Songlänge', 'Avg. song length'))}
      ${stat(pct(explicitShare), t('Explicit-Anteil', 'Explicit share'))}
      ${h ? stat(hrs(h.musicMs), t('Stunden Musik insgesamt', 'Hours of music in total'), t('aus deinem Datenexport', 'from your data export')) : ''}
    </section>

    <section class="grid-3">
      ${champs
        .map(
          (c) => `<div class="card champ">
        <div class="champ-head">${t('Nr. 1', 'No. 1')} · ${rangeOf(c.r).label}</div>
        <div class="champ-art">${img(c.a?.images, 'large') ? `<img src="${esc(img(c.a.images, 'large'))}" alt="">` : ''}</div>
        <div class="champ-name">${esc(c.a?.name || '–')}</div>
        <div class="champ-song">♪ ${esc(c.tr?.name || '–')} <span class="muted">– ${esc(c.tr ? artistNames(c.tr) : '')}</span> ${c.tr ? streamBadge(streamsOfTrack(c.tr.uri)) : ''}</div>
      </div>`,
        )
        .join('')}
    </section>

    <section class="grid-3">
      <div class="card">
        <h2>${t('Aus welcher Zeit deine Musik stammt', 'When your music was released')}</h2>
        <p class="muted small">${t('Erscheinungsjahrzehnt deiner Top-Songs', 'Release decade of your top songs')} (${rangeOf('long_term').label})</p>
        ${barChart(decadeData(years), { height: 150, fmt: (v) => `${v} ${t('Songs', 'songs')}` })}
      </div>
      <div class="card">
        <h2>${t('Wie lang deine Lieblingssongs sind', 'How long your favourite songs are')}</h2>
        <p class="muted small">${t('Songs nach Länge in Minuten', 'Songs by length in minutes')} (${rangeOf('long_term').label})</p>
        ${barChart(lengthBuckets(lt.map((x) => x.duration_ms)), { height: 150 })}
      </div>
      <div class="card">
        <h2>${t('Zuletzt gehört', 'Recently played')}</h2>
        <p class="muted small">${recent.length} ${t('Songs', 'songs')} · ${mins(recentMs)} ${t('Minuten', 'minutes')}</p>
        <div class="mini-list">${recent
          .slice(0, 6)
          .map(
            (r) => `<a class="mini" href="${esc(safeUrl(r.track.external_urls?.spotify))}" target="_blank" rel="noopener"><div class="thumb">${img(r.track.album?.images) ? `<img src="${esc(img(r.track.album.images))}" alt="">` : ''}</div><div class="meta"><div class="title">${esc(r.track.name)}</div><div class="sub">${esc(artistNames(r.track))}</div></div><span class="right muted small">${ago(Date.parse(r.played_at))}</span></a>`,
          )
          .join('')}</div>
        <a class="link" href="#recent">${t('Alle anzeigen', 'Show all')} →</a>
      </div>
    </section>

    <section class="card cta">
      <div>
        <h2>${h ? t(`${hrs(h.musicMs)} Stunden Musik seit ${new Date(h.firstTs).getFullYear()}`, `${hrs(h.musicMs)} hours of music since ${new Date(h.firstTs).getFullYear()}`) : t('Willst du echte Stream-Zahlen?', 'Want real stream counts?')}</h2>
        <p class="muted">${
          h
            ? t(`Aus deinem Datenexport: ${num(h.plays)} Streams, ${num(h.uniqueTracks)} verschiedene Songs.`, `From your data export: ${num(h.plays)} streams, ${num(h.uniqueTracks)} different songs.`)
            : t(
                'Spotify verrät über die Schnittstelle nicht, wie oft du einen Song gehört hast – nur Ranglisten. Mit deinem kostenlosen Datenexport siehst du jeden Stream seit Account-Start.',
                'Spotify’s API doesn’t tell how often you played a song – only rankings. Your free data export contains every stream since you created your account.',
              )
        }</p>
      </div>
      <a class="btn primary" href="#history">${h ? t('Zum Verlauf', 'Open history') : t('Verlauf importieren', 'Import history')}</a>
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
        const p = item.duration_ms ? (np.progress_ms / item.duration_ms) * 100 : 0;
        box.innerHTML = `<a class="card now" href="${esc(safeUrl(item.external_urls?.spotify))}" target="_blank" rel="noopener">
          <div class="thumb lg">${cover ? `<img src="${esc(cover)}" alt="">` : ''}</div>
          <div class="meta"><div class="eyebrow">${np.is_playing ? `<span class="eq"><i></i><i></i><i></i></span> ${t('Läuft gerade', 'Now playing')}` : t('Pausiert', 'Paused')}</div>
          <div class="title">${esc(item.name)} ${item.uri ? streamBadge(streamsOfTrack(item.uri)) : ''}</div><div class="sub">${esc(item.artists ? artistNames(item) : item.show?.name)}</div>
          <div class="progress"><div style="width:${p}%"></div></div></div></a>`;
      } catch {
        box.innerHTML = '';
      }
    };
    load();
    state.timers.push(setInterval(load, 15000));
  },
};
