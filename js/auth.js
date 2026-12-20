// Spotify login via Authorization Code + PKCE (no client secret, no server, runs fully in the browser).
//
// Privacy by design:
// - Access & refresh tokens live ONLY in memory (a JS variable). Nothing is written to localStorage,
//   cookies or IndexedDB. Closing or reloading the tab forgets them.
// - sessionStorage (tab-scoped, deleted when the tab closes) holds only what must survive the
//   redirect to Spotify and back: the one-time PKCE verifier/state (deleted right after login),
//   the Client ID (not a secret) and the page you were on.
import { DEFAULT_CLIENT_ID } from './config.js';
import { t } from './i18n.js';

const SS = {
  clientId: 'ss_client_id',
  verifier: 'ss_pkce_verifier',
  state: 'ss_pkce_state',
  auto: 'ss_auto_login',
  returnHash: 'ss_return_hash',
};

// Read-only access to listening data + creating/filling playlists. Nothing else
// (no playback control, no deleting, no email/subscription details).
export const SCOPES = [
  'user-top-read',
  'user-read-recently-played',
  'user-read-currently-playing',
  'user-follow-read',
  'user-library-read',
  'playlist-read-private',
  'playlist-modify-private',
  'playlist-modify-public',
  'ugc-image-upload',
].join(' ');

// The folder the app is served from, e.g. https://user.github.io/spotystats/ or http://127.0.0.1:8888/
// (Spotify only allows http for loopback IPs, so locally the app always runs on 127.0.0.1.)
const basePath = () => location.pathname.replace(/[^/]*$/, '');
export const redirectUri = () => `${location.origin}${basePath()}`;

export const getClientId = () => sessionStorage.getItem(SS.clientId) || DEFAULT_CLIENT_ID || '';
export const setClientId = (id) => sessionStorage.setItem(SS.clientId, id.trim());
export const hasDefaultClientId = () => !!DEFAULT_CLIENT_ID;

let token = null; // { access_token, refresh_token, expires_at } – memory only

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  // rejection sampling keeps the distribution uniform
  const out = [];
  while (out.length < len) {
    for (const b of crypto.getRandomValues(new Uint8Array(len))) {
      if (b < 198 && out.length < len) out.push(chars[b % 66]);
    }
  }
  return out.join('');
}

function base64url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function login() {
  const verifier = randomString(64);
  const state = randomString(24);
  sessionStorage.setItem(SS.verifier, verifier);
  sessionStorage.setItem(SS.state, state);
  sessionStorage.setItem(SS.returnHash, location.hash || '');
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: getClientId(),
    scope: SCOPES,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  });
  location.assign(`https://accounts.spotify.com/authorize?${params}`);
}

async function tokenRequest(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getClientId(), ...body }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || t(`Token-Fehler (${res.status})`, `Token error (${res.status})`));
  token = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || token?.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
  };
  return token;
}

/** Exchanges ?code=… after the redirect back from Spotify. Returns true if a login just finished. */
export async function handleCallback() {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const error = params.get('error');
  if (!code && !error) return false;
  const verifier = sessionStorage.getItem(SS.verifier);
  const expectedState = sessionStorage.getItem(SS.state);
  const returnHash = sessionStorage.getItem(SS.returnHash) || '';
  // Remove the one-time values and the ?code from the address bar right away
  sessionStorage.removeItem(SS.verifier);
  sessionStorage.removeItem(SS.state);
  sessionStorage.removeItem(SS.returnHash);
  history.replaceState(null, '', `${basePath()}${returnHash}`);
  if (error) {
    sessionStorage.removeItem(SS.auto);
    throw new Error(error === 'access_denied' ? t('Anmeldung abgebrochen.', 'Login cancelled.') : t(`Spotify-Fehler: ${error}`, `Spotify error: ${error}`));
  }
  if (!expectedState || params.get('state') !== expectedState) {
    sessionStorage.removeItem(SS.auto);
    throw new Error(t('Anmeldung ungültig (State stimmt nicht). Bitte erneut versuchen.', 'Invalid login (state mismatch). Please try again.'));
  }
  try {
    await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier });
  } catch (e) {
    sessionStorage.removeItem(SS.auto);
    throw e;
  }
  sessionStorage.setItem(SS.auto, '1');
  return true;
}

export const isLoggedIn = () => !!token;
/** After a reload the token is gone; if this tab was logged in, log in again silently. */
export const shouldAutoLogin = () => sessionStorage.getItem(SS.auto) === '1' && !!getClientId();

let refreshing = null;
export async function refresh() {
  if (!token?.refresh_token) throw new Error(t('Sitzung abgelaufen. Bitte neu anmelden.', 'Session expired. Please log in again.'));
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: token.refresh_token }).finally(
    () => (refreshing = null),
  );
  return refreshing;
}

export async function getAccessToken() {
  if (!token) throw new Error(t('Nicht angemeldet', 'Not logged in'));
  if (Date.now() < token.expires_at) return token.access_token;
  return (await refresh()).access_token;
}

/** Forget everything this tab knows. */
export function logout() {
  token = null;
  const lang = sessionStorage.getItem('ss_lang');
  sessionStorage.clear();
  if (lang) sessionStorage.setItem('ss_lang', lang);
}

/** Removes data that older versions of the app stored permanently. */
export function purgeLegacyStorage() {
  for (const k of ['ss_client_id', 'ss_token', 'ss_ath_playlist']) localStorage.removeItem(k);
  try {
    indexedDB.deleteDatabase('spotystats');
  } catch {}
}
