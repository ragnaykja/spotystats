import { t } from './i18n.js';
// Import & aggregation of the Spotify data export (privacy settings → "Extended streaming history"
// or the basic "Account data" export). Files are read locally; nothing is uploaded or stored.
// The result lives only in memory and is gone when the tab is closed or reloaded.

const PLAY_MIN_MS = 30_000; // a stream counts as a "play" from 30 seconds on

// ---------- Parsing ----------
function normalize(row) {
  // Extended streaming history
  if ('ts' in row && 'ms_played' in row) {
    return {
      ts: Date.parse(row.ts),
      ms: row.ms_played || 0,
      track: row.master_metadata_track_name,
      artist: row.master_metadata_album_artist_name,
      album: row.master_metadata_album_album_name,
      uri: row.spotify_track_uri,
      episode: row.episode_name,
      show: row.episode_show_name,
      skipped: row.skipped === true,
      shuffle: row.shuffle === true,
      platform: row.platform,
      ext: true,
    };
  }
  // Basic account data export
  if ('endTime' in row && 'msPlayed' in row) {
    const isPodcast = 'podcastName' in row || 'episodeName' in row;
    return {
      ts: Date.parse(`${row.endTime.replace(' ', 'T')}:00Z`),
      ms: row.msPlayed || 0,
      track: isPodcast ? null : row.trackName,
      artist: isPodcast ? null : row.artistName,
      album: null,
      uri: null,
      episode: isPodcast ? row.episodeName : null,
      show: isPodcast ? row.podcastName : null,
      ext: false,
    };
  }
  return null;
}

function platformName(p) {
  const s = (p || '').toLowerCase();
  if (!s) return 'unknown';
  if (s.includes('android')) return 'Android';
  if (s.includes('ios') || s.includes('iphone') || s.includes('ipad')) return 'iPhone / iPad';
  if (s.includes('os x') || s.includes('osx') || s.includes('macos') || s.includes('mac')) return 'Mac';
  if (s.includes('windows')) return 'Windows';
  if (s.includes('linux')) return 'Linux';
  if (s.includes('web')) return 'Web Player';
  if (s.includes('cast') || s.includes('sonos') || s.includes('partner') || s.includes('tv') || s.includes('speaker'))
    return 'speaker';
  return 'other';
}

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function importFiles(files, onProgress) {
  const rows = [];
  const jsonFiles = [...files].filter((f) => f.name.toLowerCase().endsWith('.json'));
  let used = 0;
  for (const [i, f] of jsonFiles.entries()) {
    onProgress?.(`${t('Lese', 'Reading')} ${f.name} (${i + 1}/${jsonFiles.length}) …`);
    let data;
    try {
      data = JSON.parse(await f.text());
    } catch {
      continue;
    }
    if (!Array.isArray(data)) continue;
    let any = false;
    for (const r of data) {
      const n = r && typeof r === 'object' ? normalize(r) : null;
      if (n && !Number.isNaN(n.ts)) {
        rows.push(n);
        any = true;
      }
    }
    if (any) used++;
  }
  if (!rows.length) {
    throw new Error(
      t(
        'In den Dateien wurde kein Streaming-Verlauf gefunden. Wähle die Dateien „Streaming_History_Audio_…json“ (erweitert) oder „StreamingHistory…json“ aus.',
        'No streaming history found in these files. Select the “Streaming_History_Audio_…json” (extended) or “StreamingHistory…json” files.',
      ),
    );
  }
  onProgress?.(`${t('Werte', 'Analysing')} ${rows.length.toLocaleString()} ${t('Streams aus', 'streams')} …`);
  await new Promise((r) => setTimeout(r, 20));
  const agg = aggregate(rows);
  agg.files = used;
  return agg;
}

export function aggregate(rows) {
  rows.sort((a, b) => a.ts - b.ts);
  const seen = new Set();
  const tracks = new Map();
  const artists = new Map();
  const albums = new Map();
  const yearTracks = new Map(); // year -> Map(trackKey -> plays)
  const yearArtists = new Map(); // year -> Map(artist -> ms)
  const years = {};
  const yearPlays = {};
  const months = {};
  const heat = Array(7 * 24).fill(0); // weekday (Mon=0) * 24 + hour, in ms
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0); // Mon..Sun
  const platforms = {};
  const days = new Map();
  let totalMs = 0, musicMs = 0, podcastMs = 0, streams = 0, plays = 0, skips = 0, shuffles = 0, extStreams = 0;
  const shows = new Map();

  for (const r of rows) {
    const dedupe = `${r.ts}|${r.track || r.episode}|${r.ms}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    if (r.ms <= 0) continue;

    const d = new Date(r.ts);
    const y = d.getFullYear();
    totalMs += r.ms;
    streams++;
    const wd = (d.getDay() + 6) % 7;
    hours[d.getHours()] += r.ms;
    weekdays[wd] += r.ms;
    heat[wd * 24 + d.getHours()] += r.ms;
    years[y] = (years[y] || 0) + r.ms;
    const mk = `${y}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months[mk] = (months[mk] || 0) + r.ms;
    const dk = dayKey(d);
    days.set(dk, (days.get(dk) || 0) + r.ms);
    if (r.ext) {
      extStreams++;
      if (r.skipped) skips++;
      if (r.shuffle) shuffles++;
      const p = platformName(r.platform);
      platforms[p] = (platforms[p] || 0) + r.ms;
    }

    if (!r.track || !r.artist) {
      if (r.episode || r.show) {
        podcastMs += r.ms;
        const s = r.show || '?';
        shows.set(s, (shows.get(s) || 0) + r.ms);
      }
      continue;
    }

    musicMs += r.ms;
    const isPlay = r.ms >= PLAY_MIN_MS;
    if (isPlay) plays++;
    const key = r.uri || `${r.artist.toLowerCase()}|${r.track.toLowerCase()}`;
    let t = tracks.get(key);
    if (!t) {
      t = { k: key, n: r.track, a: r.artist, al: r.album, uri: r.uri, p: 0, ms: 0, s: 0, sk: 0, f: r.ts, l: r.ts };
      tracks.set(key, t);
    }
    t.ms += r.ms;
    t.s++; // every stream, also short ones
    if (r.skipped) t.sk++;
    t.l = r.ts;
    if (isPlay) {
      t.p++;
      yearPlays[y] = (yearPlays[y] || 0) + 1;
    }

    let a = artists.get(r.artist);
    if (!a) artists.set(r.artist, (a = { n: r.artist, p: 0, ms: 0, tracks: new Set(), f: r.ts }));
    a.ms += r.ms;
    a.tracks.add(key);
    if (isPlay) a.p++;

    if (r.album) {
      const ak = `${r.artist}|${r.album}`;
      let al = albums.get(ak);
      if (!al) albums.set(ak, (al = { n: r.album, a: r.artist, p: 0, ms: 0 }));
      al.ms += r.ms;
      if (isPlay) al.p++;
    }

    if (isPlay) {
      if (!yearTracks.has(y)) yearTracks.set(y, new Map());
      const yt = yearTracks.get(y);
      yt.set(key, (yt.get(key) || 0) + 1);
    }
    if (!yearArtists.has(y)) yearArtists.set(y, new Map());
    const ya = yearArtists.get(y);
    ya.set(r.artist, (ya.get(r.artist) || 0) + r.ms);
  }

  // streaks & top day
  const dayList = [...days.keys()].sort();
  let longest = 0, cur = 0, prev = null;
  for (const k of dayList) {
    const t = new Date(`${k}T12:00:00`).getTime();
    cur = prev !== null && Math.round((t - prev) / 864e5) === 1 ? cur + 1 : 1;
    longest = Math.max(longest, cur);
    prev = t;
  }
  let topDay = null;
  for (const [k, ms] of days) if (!topDay || ms > topDay.ms) topDay = { date: k, ms };

  const trackList = [...tracks.values()].sort((a, b) => b.p - a.p || b.ms - a.ms);
  // discoveries: in which year did you hear an artist / a song for the first time?
  const discoveredArtists = {};
  for (const a of artists.values()) {
    const y = new Date(a.f).getFullYear();
    discoveredArtists[y] = (discoveredArtists[y] || 0) + 1;
  }
  const discoveredTracks = {};
  for (const t of tracks.values()) {
    const y = new Date(t.f).getFullYear();
    discoveredTracks[y] = (discoveredTracks[y] || 0) + 1;
  }
  // one-hit wonders: songs you streamed exactly once
  let onceOnly = 0;
  for (const t of tracks.values()) if (t.s === 1) onceOnly++;
  const yearTop = {};
  for (const [y, m] of yearTracks) {
    yearTop[y] = [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([k, p]) => {
        const t = tracks.get(k);
        return { n: t.n, a: t.a, uri: t.uri, p };
      });
  }
  const yearArtistTop = {};
  for (const [y, m] of yearArtists) {
    yearArtistTop[y] = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, ms]) => ({ n, ms }));
  }

  return {
    version: 1,
    importedAt: Date.now(),
    format: extStreams ? 'extended' : 'basic',
    totalMs, musicMs, podcastMs, streams, plays,
    skipRate: extStreams ? skips / extStreams : null,
    shuffleRate: extStreams ? shuffles / extStreams : null,
    firstTs: rows[0]?.ts,
    lastTs: rows.at(-1)?.ts,
    activeDays: days.size,
    longestStreak: longest,
    topDay,
    hours, weekdays, years, yearPlays, months, heat, platforms,
    discoveredArtists, discoveredTracks, onceOnly,
    uniqueTracks: tracks.size,
    uniqueArtists: artists.size,
    tracks: trackList,
    artists: [...artists.values()]
      .map((a) => ({ n: a.n, p: a.p, ms: a.ms, t: a.tracks.size, f: a.f }))
      .sort((a, b) => b.ms - a.ms),
    albums: [...albums.values()].sort((a, b) => b.ms - a.ms),
    shows: [...shows.entries()].map(([n, ms]) => ({ n, ms })).sort((a, b) => b.ms - a.ms).slice(0, 50),
    yearTop,
    yearArtistTop,
  };
}

/** Lookup maps for showing stream counts next to API data (not stored anywhere). */
export function withIndex(agg) {
  agg.byUri = new Map(agg.tracks.filter((t) => t.uri).map((t) => [t.uri, t]));
  agg.byArtist = new Map(agg.artists.map((a) => [a.n, a]));
  return agg;
}
