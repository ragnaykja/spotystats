import { t, locale } from '../i18n.js';
import { getTop, getRecent, getNowPlaying, getCounts } from '../api.js';
import {
  $, esc, num, pct, img, safeUrl, artistNames, ago, rangeOf, state, streamBadge, streamsOfTrack, streamsOfArtist, genreScores, yearSummary,
} from '../util.js';
import { minutesSection, minutesTeaser } from './minutes.js';

const strip = (items) =>
  `<section class="strip">${items
    .filter(Boolean)
    .map(([v, l, s]) => `<div class="strip-item"><div class="strip-v">${v}</div><div class="strip-l">${esc(l)}</div>${s ? `<div class="strip-s">${esc(s)}</div>` : ''}</div>`)
    .join('')}</section>`;

const secHead = (eyebrow, title, link) =>
  `<div class="sec-head"><div><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(title)}</h2></div>${link ? `<a class="more" href="${link[0]}">${esc(link[1])} →</a>` : ''}</div>`;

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
    const h = state.history;
    const ltIds = new Set(lt.map((x) => x.id));
    const mtIds = new Set(mt.map((x) => x.id));
    const loyal = st.length ? st.filter((x) => ltIds.has(x.id)).length / st.length : null;
    const evergreen = st.filter((x) => ltIds.has(x.id) && mtIds.has(x.id)).length;
    const uniqueArtists = new Set(lt.flatMap((x) => x.artists.map((a) => a.id))).size;
    const genres = genreScores(ma).slice(0, 6);
    const heroImg = img(la[0]?.images, 'large');
    const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

    const focusYear = h ? new Date(h.lastTs).getFullYear() : null;
    const ys = h ? yearSummary(h, focusYear) : null;

    return `
    <header class="hero">
      ${heroImg ? `<div class="hero-bg" style="background-image:url('${esc(heroImg)}')"></div>` : ''}
      <div class="hero-inner">
        <div class="hero-img">${heroImg ? `<img src="${esc(heroImg)}" alt="">` : ''}</div>
        <div class="hero-text">
          <p class="eyebrow">${t('Hey', 'Hey')} ${esc(me.display_name || '')} · ${esc(today)}</p>
          <h1>${t('Dein Jahr gehört', 'Your year belongs to')} <span class="grad">${esc(la[0]?.name || t('der Musik', 'music'))}</span>.</h1>
          <p class="hero-sub">${t('Lieblingssong', 'Favourite song')}: <b>${esc(lt[0]?.name || '–')}</b> <span class="muted">– ${esc(lt[0] ? artistNames(lt[0]) : '')}</span> ${lt[0] ? streamBadge(streamsOfTrack(lt[0].uri)) : ''}</p>
          <div id="nowPlaying"></div>
        </div>
      </div>
    </header>

    ${strip([
      ys && [num(ys.total / 6e4), focusYear === new Date().getFullYear() ? t('Minuten dieses Jahr', 'Minutes this year') : t(`Minuten ${focusYear}`, `Minutes in ${focusYear}`), t('aus deinem Datenexport', 'from your data export')],
      ys && [num(ys.plays), t('Streams', 'Streams'), String(focusYear)],
      [num(counts.saved), t('Gespeicherte Songs', 'Saved songs')],
      [num(counts.playlists), t('Playlists', 'Playlists')],
      [num(counts.following), t('Gefolgte Künstler', 'Followed artists')],
      [num(uniqueArtists), t('Künstler in deinen Top-Songs', 'Artists in your top songs'), rangeOf('long_term').label],
      [pct(loyal), t('Treue-Quote', 'Loyalty'), t('aktuelle Top-Songs, die auch Jahres-Favoriten sind', 'current top songs that are also yearly favourites')],
      [num(evergreen), t('Dauerbrenner', 'Evergreens'), t('in allen drei Zeiträumen top', 'top in all three periods')],
    ])}

    ${h ? minutesSection(h, focusYear) : minutesTeaser()}

    <div class="cols-2">
      <section>
        ${secHead(rangeOf('short_term').label, t('Deine Top-Songs', 'Your top songs'), ['#tracks', t('Alle 99', 'All 99')])}
        <ol class="rank-list">${st
          .slice(0, 10)
          .map(
            (x, i) => `<li><a href="${esc(safeUrl(x.external_urls?.spotify))}" target="_blank" rel="noopener">
              <span class="rank">${i + 1}</span>
              <span class="thumb">${img(x.album?.images) ? `<img src="${esc(img(x.album.images))}" alt="" loading="lazy">` : ''}</span>
              <span class="meta"><span class="title">${esc(x.name)}</span><span class="sub">${esc(artistNames(x))}</span></span>
              ${streamBadge(streamsOfTrack(x.uri))}</a></li>`,
          )
          .join('')}</ol>
      </section>
      <section>
        ${secHead(rangeOf('short_term').label, t('Deine Top-Künstler', 'Your top artists'), ['#artists', t('Alle', 'All')])}
        <div class="artist-row">${sa
          .slice(0, 8)
          .map((a, i) => {
            const s = streamsOfArtist(a.name);
            return `<a class="artist-chip" href="${esc(safeUrl(a.external_urls?.spotify))}" target="_blank" rel="noopener">
              <span class="chip-img">${img(a.images) ? `<img src="${esc(img(a.images, 'large'))}" alt="" loading="lazy">` : ''}<span class="chip-rank">${i + 1}</span></span>
              <span class="chip-name">${esc(a.name)}</span>${s ? `<span class="chip-sub">${num(s.p)} Streams</span>` : ''}</a>`;
          })
          .join('')}</div>
      </section>
    </div>

    <div class="cols-3">
      <section>
        ${secHead(t('Nr. 1', 'No. 1'), t('Deine Spitzenreiter', 'Your number ones'))}
        <ul class="champs">${[
          ['short_term', st[0], sa[0]],
          ['medium_term', mt[0], ma[0]],
          ['long_term', lt[0], la[0]],
        ]
          .map(
            ([r, tr, a]) => `<li>
            <span class="thumb round lg">${img(a?.images) ? `<img src="${esc(img(a.images))}" alt="">` : ''}</span>
            <span class="meta"><span class="eyebrow">${rangeOf(r).label}</span><span class="title">${esc(a?.name || '–')}</span><span class="sub">♪ ${esc(tr?.name || '–')}</span></span></li>`,
          )
          .join('')}</ul>
      </section>
      <section>
        ${secHead(rangeOf('medium_term').label, t('Deine Genres', 'Your genres'), ['#genres', t('Alle', 'All')])}
        ${
          genres.length
            ? `<ul class="bars-h">${genres
                .map((g) => `<li data-tip="${esc(`${g.g}: ${(g.share * 100).toFixed(1)} %`)}"><span class="bh-label">${esc(g.g)}</span><span class="bh-track"><span style="width:${(g.share / genres[0].share) * 100}%"></span></span><span class="bh-val">${Math.round(g.share * 100)} %</span></li>`)
                .join('')}</ul>`
            : `<p class="muted">${t('Spotify liefert für deine Künstler gerade keine Genres.', 'Spotify currently returns no genres for your artists.')}</p>`
        }
      </section>
      <section>
        ${secHead(t('Verlauf', 'History'), t('Zuletzt gehört', 'Recently played'), ['#recent', t('Alle 50', 'All 50')])}
        <ul class="plain-list">${recent
          .slice(0, 6)
          .map(
            (r) => `<li><a href="${esc(safeUrl(r.track.external_urls?.spotify))}" target="_blank" rel="noopener"><span class="thumb sm">${img(r.track.album?.images) ? `<img src="${esc(img(r.track.album.images))}" alt="">` : ''}</span><span class="meta"><span class="title">${esc(r.track.name)}</span><span class="sub">${esc(artistNames(r.track))}</span></span><span class="right">${ago(Date.parse(r.played_at))}</span></a></li>`,
          )
          .join('')}</ul>
      </section>
    </div>`;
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
        box.innerHTML = `<a class="now" href="${esc(safeUrl(item.external_urls?.spotify))}" target="_blank" rel="noopener">
          <span class="thumb">${cover ? `<img src="${esc(cover)}" alt="">` : ''}</span>
          <span class="meta"><span class="eyebrow">${np.is_playing ? `<span class="eq"><i></i><i></i><i></i></span> ${t('Läuft gerade', 'Now playing')}` : t('Pausiert', 'Paused')}</span>
          <span class="title">${esc(item.name)}</span><span class="sub">${esc(item.artists ? artistNames(item) : item.show?.name)}</span>
          <span class="progress"><span style="width:${p}%"></span></span></span></a>`;
      } catch {
        box.innerHTML = '';
      }
    };
    load();
    state.timers.push(setInterval(load, 15000));
  },
};
