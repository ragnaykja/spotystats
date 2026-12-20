// Spotify login via Authorization Code + PKCE (no client secret, runs fully in the browser).
import { DEFAULT_CLIENT_ID } from './config.js';

const LS = {
  clientId: 'ss_client_id',
  token: 'ss_token',
  verifier: 'ss_pkce_verifier',
  state: 'ss_pkce_state',
};

export const SCOPES = [
  'user-read-private',
  'user-top-read',
  'user-read-recently-played',
  'user-read-currently-playing',
  'user-read-playback-state',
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

export const getClientId = () => localStorage.getItem(LS.clientId) || DEFAULT_CLIENT_ID || '';
export const usesOwnClientId = () => !!localStorage.getItem(LS.clientId);
export const setClientId = (id) => localStorage.setItem(LS.clientId, id.trim());

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function base64url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function sha256(text) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
}

export async function login() {
  const verifier = randomString(64);
  const state = randomString(16);
  sessionStorage.setItem(LS.verifier, verifier);
  sessionStorage.setItem(LS.state, state);
  const challenge = base64url(await sha256(verifier));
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

function saveToken(data) {
  const prev = readToken();
  const token = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || prev?.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
  };
  localStorage.setItem(LS.token, JSON.stringify(token));
  return token;
}

function readToken() {
  try {
    return JSON.parse(localStorage.getItem(LS.token));
  } catch {
    return null;
  }
}

async function tokenRequest(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getClientId(), ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error_description || data.error || `Token-Fehler (${res.status})`);
  }
  return saveToken(data);
}

/** Exchanges ?code=… after the redirect back from Spotify. Returns true if a login just finished. */
export async function handleCallback() {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const error = params.get('error');
  if (!code && !error) return false;
  history.replaceState(null, '', `${basePath()}${location.hash}`);
  if (error) throw new Error(error === 'access_denied' ? 'Anmeldung abgebrochen.' : `Spotify-Fehler: ${error}`);
  if (params.get('state') !== sessionStorage.getItem(LS.state)) {
    throw new Error('Anmeldung ungültig (State stimmt nicht). Bitte erneut versuchen.');
  }
  await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    code_verifier: sessionStorage.getItem(LS.verifier),
  });
  sessionStorage.removeItem(LS.verifier);
  sessionStorage.removeItem(LS.state);
  return true;
}

export const isLoggedIn = () => !!readToken()?.refresh_token;

let refreshing = null;
export async function refresh() {
  const token = readToken();
  if (!token?.refresh_token) throw new Error('Nicht angemeldet');
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: token.refresh_token }).finally(
    () => (refreshing = null),
  );
  return refreshing;
}

export async function getAccessToken() {
  const token = readToken();
  if (!token) throw new Error('Nicht angemeldet');
  if (Date.now() < token.expires_at) return token.access_token;
  return (await refresh()).access_token;
}

export function logout() {
  localStorage.removeItem(LS.token);
}

export function resetApp() {
  localStorage.removeItem(LS.token);
  localStorage.removeItem(LS.clientId);
}
