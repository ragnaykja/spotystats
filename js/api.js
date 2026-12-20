import { getAccessToken, refresh } from './auth.js';
import { t } from './i18n.js';

const BASE = 'https://api.spotify.com/v1';
const cache = new Map();

export class ApiError extends Error {
  constructor(status, message, path) {
    super(message);
    this.status = status;
    this.path = path;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(path, { method = 'GET', body, raw = false, headers = {} } = {}) {
  const url = path.startsWith('http') ? path : BASE + path;
  for (let attempt = 0; attempt < 5; attempt++) {
    const token = await getAccessToken();
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (res.status === 401 && attempt === 0) {
      await refresh();
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get('Retry-After') || 2) * 1000;
      await sleep(Math.min(wait, 15000));
      continue;
    }
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const j = await res.json();
        msg = j.error?.message || j.error_description || JSON.stringify(j);
      } catch {}
      throw new ApiError(res.status, msg, path);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  throw new ApiError(429, t('Spotify drosselt gerade die Anfragen. Bitte kurz warten.', 'Spotify is rate-limiting requests right now. Please wait a moment.'), path);
}

/** Cached GET for data that doesn't change within a session. */
export function cached(path) {
  if (!cache.has(path)) {
    const p = api(path).catch((e) => {
      cache.delete(path);
      throw e;
    });
    cache.set(path, p);
  }
  return cache.get(path);
}

export const clearCache = () => cache.clear();

/** Top tracks/artists: Spotify returns up to ~99 items via two pages. */
export async function getTop(type, range) {
  const first = await cached(`/me/top/${type}?time_range=${range}&limit=50&offset=0`);
  let items = first.items || [];
  if (first.total > 50) {
    const second = await cached(`/me/top/${type}?time_range=${range}&limit=50&offset=49`).catch(() => null);
    const seen = new Set(items.map((i) => i.id));
    for (const it of second?.items || []) if (!seen.has(it.id)) items.push(it);
  }
  return items;
}

export const getRecent = () => cached('/me/player/recently-played?limit=50').then((r) => r.items || []);

export const getNowPlaying = () => api('/me/player/currently-playing?additional_types=track,episode');

export async function getCounts() {
  const [saved, playlists, following] = await Promise.allSettled([
    cached('/me/tracks?limit=1'),
    cached('/me/playlists?limit=1'),
    cached('/me/following?type=artist&limit=1'),
  ]);
  return {
    saved: saved.value?.total,
    playlists: playlists.value?.total,
    following: following.value?.artists?.total,
  };
}

/** Covers for tracks by ID (GET /tracks?ids=, max 50 per call). Fails silently. */
export async function getTracksByIds(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    try {
      const r = await cached(`/tracks?ids=${chunk.join(',')}`);
      for (const t of r.tracks || []) if (t) out.set(t.id, t);
    } catch {
      break;
    }
  }
  return out;
}

/** All saved songs (paged, max `max`). Kept in memory for this session only. */
let savedCache = null;
export async function getAllSaved(onProgress, max = 5000) {
  if (savedCache) return savedCache;
  const items = [];
  let url = '/me/tracks?limit=50';
  let total = 0;
  while (url && items.length < max) {
    const r = await api(url);
    total = r.total;
    items.push(...(r.items || []).filter((i) => i?.track));
    onProgress?.(items.length, Math.min(total, max));
    url = r.next;
  }
  savedCache = { items, total };
  return savedCache;
}

let playlistCache = null;
export async function getAllPlaylists(max = 1000) {
  if (playlistCache) return playlistCache;
  const items = [];
  let url = '/me/playlists?limit=50';
  let total = 0;
  while (url && items.length < max) {
    const r = await api(url);
    total = r.total;
    items.push(...(r.items || []).filter(Boolean));
    url = r.next;
  }
  playlistCache = { items, total };
  return playlistCache;
}
/** Track count of a playlist object (field was renamed from `tracks` to `items` in 2026). */
export const playlistSize = (p) => p?.items?.total ?? p?.tracks?.total ?? 0;

export function clearAllCaches() {
  cache.clear();
  savedCache = null;
  playlistCache = null;
}

export async function searchTrackUri(name, artist) {
  const q = `track:${name.replace(/"/g, '')} artist:${artist.replace(/"/g, '')}`;
  const r = await api(`/search?type=track&limit=1&q=${encodeURIComponent(q)}`);
  return r.tracks?.items?.[0]?.uri || null;
}

/**
 * Creates a playlist (or replaces the contents of an existing one) and fills it.
 * Uses the endpoints valid since Spotify's Feb 2026 API change: POST /me/playlists, /playlists/{id}/items.
 */
export async function savePlaylist({ name, description, isPublic, uris, coverBase64, existingId, onProgress }) {
  let playlist = null;
  let rest = uris;
  if (existingId) {
    try {
      playlist = await api(`/playlists/${existingId}`);
      await api(`/playlists/${existingId}`, { method: 'PUT', body: { name, description, public: isPublic } });
      await api(`/playlists/${existingId}/items`, { method: 'PUT', body: { uris: uris.slice(0, 100) } });
      rest = uris.slice(100);
      onProgress?.(Math.min(100, uris.length), uris.length);
    } catch (e) {
      console.warn('Konnte bestehende Playlist nicht aktualisieren, lege neue an.', e);
      playlist = null;
      rest = uris;
    }
  }
  if (!playlist) {
    playlist = await api('/me/playlists', { method: 'POST', body: { name, description, public: isPublic } });
  }
  const done0 = uris.length - rest.length;
  for (let i = 0; i < rest.length; i += 100) {
    await api(`/playlists/${playlist.id}/items`, { method: 'POST', body: { uris: rest.slice(i, i + 100) } });
    onProgress?.(done0 + Math.min(i + 100, rest.length), uris.length);
  }
  let coverOk = true;
  if (coverBase64) {
    try {
      await api(`/playlists/${playlist.id}/images`, {
        method: 'PUT',
        raw: true,
        body: coverBase64,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    } catch (e) {
      console.warn('Cover-Upload fehlgeschlagen', e);
      coverOk = false;
    }
  }
  return { playlist, coverOk };
}
