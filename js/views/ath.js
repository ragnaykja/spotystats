import { t } from '../i18n.js';
import { api, getTop, getTracksByIds, searchTrackUri, savePlaylist } from '../api.js';
import { $, $$, esc, num, mins, img, safeUrl, artistNames, state, rerender, pageHead, shortDate } from '../util.js';

const athState = { source: null, count: 50, sort: 'p', name: 'All-Time High', isPublic: false, cover: true, update: true };

/** Looks for one of your own playlists with exactly this name (instead of remembering an ID). */
async function findOwnPlaylist(name) {
  let url = '/me/playlists?limit=50';
  for (let page = 0; url && page < 10; page++) {
    const r = await api(url);
    const hit = (r.items || []).find((p) => p && p.owner?.id === state.me.id && p.name === name);
    if (hit) return hit;
    url = r.next;
  }
  return null;
}

async function candidates() {
  const h = state.history;
  if (athState.source === 'history' && h) {
    const key = athState.sort;
    return [...h.tracks]
      .sort((a, b) => b[key] - a[key] || b.ms - a.ms)
      .slice(0, athState.count)
      .map((x) => ({
        name: x.n,
        artist: x.a,
        uri: x.uri,
        raw: x,
        right: key === 'p' ? `${num(x.p)} Streams` : `${mins(x.ms)} ${t('Min.', 'min')}`,
        sub: t(`seit ${shortDate(x.f)}`, `since ${shortDate(x.f)}`),
      }));
  }
  const [lt, mt, st] = await Promise.all([getTop('tracks', 'long_term'), getTop('tracks', 'medium_term'), getTop('tracks', 'short_term')]);
  const seen = new Set();
  const out = [];
  for (const [list, tag] of [[lt, t('Jahr', 'year')], [mt, t('6 Mon.', '6 mo.')], [st, t('4 Wo.', '4 wk.')]]) {
    list.forEach((x, i) => {
      if (seen.has(x.id)) return;
      seen.add(x.id);
      out.push({ name: x.name, artist: artistNames(x), uri: x.uri, track: x, right: `#${i + 1} · ${tag}` });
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
  g.globalAlpha = 0.18;
  g.fillStyle = '#fff';
  [120, 220, 170, 300, 240, 360, 200, 280, 150, 230, 320, 180].forEach((h, i) => g.fillRect(24 + i * 50, 640 - h, 34, h));
  g.globalAlpha = 1;
  g.font = '800 104px system-ui, -apple-system, Segoe UI, sans-serif';
  g.textBaseline = 'top';
  const lines = [];
  let line = '';
  for (const w of title.toUpperCase().split(' ')) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > 560 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  lines.push(line);
  let y = 64;
  for (const l of lines.slice(0, 4)) {
    g.fillText(l, 44, y);
    y += 108;
  }
  g.font = '600 30px system-ui, -apple-system, Segoe UI, sans-serif';
  g.globalAlpha = 0.9;
  g.fillText(subtitle, 46, y + 14);
  let q = 0.9;
  let data;
  do {
    data = c.toDataURL('image/jpeg', q).split(',')[1];
    q -= 0.1;
  } while (data.length > 250_000 && q > 0.3);
  return data;
}

export const ath = {
  async render() {
    const h = state.history;
    athState.source ??= h ? 'history' : 'api';
    if (!h) athState.source = 'api';
    const items = await candidates();
    this.items = items;
    const counts = athState.source === 'history' ? [25, 50, 100, 200, 500] : [25, 50, 100, 150];
    if (!counts.includes(athState.count)) athState.count = 50;
    this.subtitle = athState.source === 'history' ? `${t('Seit', 'Since')} ${new Date(h.firstTs).getFullYear()} · Top ${items.length}` : `Top ${items.length}`;
    const ids = items.filter((i) => !i.track && i.uri?.startsWith('spotify:track:')).slice(0, 100).map((i) => i.uri.split(':')[2]);
    this.covers = ids.length ? await getTracksByIds(ids) : new Map();

    return `
    ${pageHead(t('All-Time-High Playlist', 'All-Time High playlist'), t('Deine meistgehörten Songs als Playlist – direkt in deinem Spotify-Account.', 'Your most played songs as a playlist – right in your Spotify account.'))}
    <section class="ath">
      <div class="card ath-config">
        <div class="field">
          <label>${t('Datenquelle', 'Data source')}</label>
          <div class="choice">
            <button class="opt ${athState.source === 'history' ? 'on' : ''}" data-src="history" ${h ? '' : 'disabled'}>
              <b>${t('Echte Stream-Zahlen', 'Real stream counts')}</b><span>${h ? t(`Aus deinem Datenexport, seit ${new Date(h.firstTs).getFullYear()}`, `From your data export, since ${new Date(h.firstTs).getFullYear()}`) : t('Erst Datenexport laden', 'Load your data export first')}</span></button>
            <button class="opt ${athState.source === 'api' ? 'on' : ''}" data-src="api">
              <b>${t('Spotify-Ranking', 'Spotify ranking')}</b><span>${t('Top-Songs der letzten ~12 Monate, aufgefüllt mit 6 Monaten & 4 Wochen (ohne Stream-Zahlen)', 'Top songs of the last ~12 months, topped up with 6 months & 4 weeks (no stream counts)')}</span></button>
          </div>
          ${h ? '' : `<p class="hint">${t('Für echtes „All-Time“ seit Account-Start: <a href="#history">Streaming-Verlauf laden</a>.', 'For a real all-time list since your account started: <a href="#history">load your streaming history</a>.')}</p>`}
        </div>
        <div class="field-row">
          <div class="field"><label for="athCount">${t('Anzahl Songs', 'Number of songs')}</label>
            <select id="athCount">${counts.map((c) => `<option ${c === athState.count ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          ${athState.source === 'history' ? `<div class="field"><label for="athSort">${t('Sortieren nach', 'Sort by')}</label>
            <select id="athSort"><option value="p" ${athState.sort === 'p' ? 'selected' : ''}>Streams</option><option value="ms" ${athState.sort === 'ms' ? 'selected' : ''}>${t('Hörminuten', 'Minutes listened')}</option></select></div>` : ''}
        </div>
        <div class="field"><label for="athName">${t('Name der Playlist', 'Playlist name')}</label><input id="athName" value="${esc(athState.name)}" maxlength="100"></div>
        <label class="check"><input type="checkbox" id="athPublic" ${athState.isPublic ? 'checked' : ''}> ${t('Öffentlich im Profil anzeigen', 'Show publicly on my profile')}</label>
        <label class="check"><input type="checkbox" id="athCover" ${athState.cover ? 'checked' : ''}> ${t('Eigenes Cover erzeugen', 'Generate a custom cover')}</label>
        <label class="check"><input type="checkbox" id="athUpdate" ${athState.update ? 'checked' : ''}> ${t('Gibt es schon eine Playlist von dir mit diesem Namen, wird sie aktualisiert statt doppelt angelegt', 'If you already have a playlist with this name, update it instead of creating a duplicate')}</label>
        <div class="cover-prev"><img id="coverImg" alt="${t('Cover-Vorschau', 'Cover preview')}"></div>
        <button class="btn primary wide" id="athCreate">${t('Playlist erstellen', 'Create playlist')}</button>
        <div id="athStatus" class="status" aria-live="polite"></div>
      </div>

      <div class="card list">
        <div class="list-head"><span>${items.length} ${t('Songs', 'songs')}</span><span class="muted small">${athState.source === 'history' ? (athState.sort === 'p' ? t('Streams ab 30 Sek.', 'Streams of 30 s+') : t('Gesamte Hörzeit', 'Total listening time')) : t('Platz im Ranking', 'Rank')}</span></div>
        ${items
          .map((it, i) => {
            const tr = it.track || (it.uri && this.covers.get(it.uri.split(':')[2]));
            const cover = img(tr?.album?.images);
            return `<div class="trow"><span class="rank">${i + 1}</span><div class="thumb">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ''}</div>
            <div class="meta"><div class="title">${esc(it.name)}</div><div class="sub">${esc(it.artist)}${it.sub ? ` · ${esc(it.sub)}` : ''}</div></div><span class="right"><b>${esc(it.right)}</b></span></div>`;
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
        const uris = [];
        let missing = 0;
        for (const [i, it] of this.items.entries()) {
          if (it.uri) uris.push(it.uri);
          else {
            status.textContent = `${t('Suche Songs in Spotify', 'Looking up songs on Spotify')} … ${i + 1}/${this.items.length}`;
            const u = await searchTrackUri(it.name, it.artist).catch(() => null);
            if (u) {
              uris.push(u);
              it.raw.uri = u;
            } else missing++;
          }
        }
        const unique = [...new Set(uris)];
        const name = athState.name.trim() || 'All-Time High';
        status.textContent = t('Erstelle Playlist …', 'Creating playlist …');
        const existing = athState.update ? await findOwnPlaylist(name).catch(() => null) : null;
        const today = new Date().toLocaleDateString(t('de-DE', 'en-GB'));
        const desc =
          athState.source === 'history'
            ? t(
                `Meine ${unique.length} meistgehörten Songs seit ${new Date(state.history.firstTs).getFullYear()} (nach ${athState.sort === 'p' ? 'Streams' : 'Hörzeit'}). Stand: ${today}. Erstellt mit Spotystats.`,
                `My ${unique.length} most played songs since ${new Date(state.history.firstTs).getFullYear()} (by ${athState.sort === 'p' ? 'streams' : 'listening time'}). As of ${today}. Made with Spotystats.`,
              )
            : t(`Meine meistgehörten Songs laut Spotify. Stand: ${today}. Erstellt mit Spotystats.`, `My most played songs according to Spotify. As of ${today}. Made with Spotystats.`);
        const { playlist, coverOk } = await savePlaylist({
          name,
          description: desc,
          isPublic: athState.isPublic,
          uris: unique,
          coverBase64: athState.cover ? makeCover(name, this.subtitle) : null,
          existingId: existing?.id || null,
          onProgress: (d, total) => (status.textContent = `${t('Füge Songs hinzu', 'Adding songs')} … ${d}/${total}`),
        });
        const link = safeUrl(playlist.external_urls?.spotify || existing?.external_urls?.spotify);
        status.innerHTML = `<div class="success">✓ ${existing ? t('Aktualisiert', 'Updated') : t('Fertig', 'Done')}! ${unique.length} ${t('Songs in', 'songs in')} „${esc(name)}“.${missing ? ` ${missing} ${t('Songs nicht gefunden.', 'songs not found.')}` : ''}${
          athState.cover && !coverOk ? ` ${t('(Cover konnte nicht hochgeladen werden.)', '(Cover upload failed.)')}` : ''
        }</div><a class="btn spotify wide" href="${esc(link)}" target="_blank" rel="noopener">${t('In Spotify öffnen', 'Open in Spotify')} ↗</a>`;
      } catch (err) {
        status.innerHTML = `<p class="error">${t('Fehler', 'Error')}: ${esc(err.message)}</p>`;
      } finally {
        btn.disabled = false;
      }
    };
  },
};
