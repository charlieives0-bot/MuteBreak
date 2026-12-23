// Spotify sign-in (PKCE, no secret) and playback control.
import { store, save, DEMO } from './store.js';

const CLIENT_ID = 'c28017efe0924d4bbf5eaf5f30130c64';
const SCOPES = 'user-modify-playback-state user-read-playback-state playlist-read-private playlist-read-collaborative';
const REDIRECT = location.origin + location.pathname;
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

const b64 = bytes => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

export const connected = () => DEMO || !!store.spotify;
export const disconnect = () => save({ spotify: null, playlist: '', playlistName: '', deviceId: '' });

export async function connect() {
  const verifier = random(), state = random();
  sessionStorage.setItem('standby.auth', JSON.stringify({ verifier, state }));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES,
    code_challenge_method: 'S256', code_challenge: b64(new Uint8Array(hash)), state,
  });
}

// Finishes sign-in if Spotify just sent the person back. Returns true if it did.
export async function finishConnect() {
  const q = new URLSearchParams(location.search);
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return false;
  history.replaceState({}, '', location.pathname);
  const sent = JSON.parse(sessionStorage.getItem('standby.auth') || 'null');
  sessionStorage.removeItem('standby.auth');
  if (q.has('error')) throw new Error("Spotify wasn't connected. Try again when you're ready.");
  if (!sent || sent.state !== q.get('state')) throw new Error("That sign-in didn't match. Connect Spotify again.");
  await token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, code_verifier: sent.verifier });
  return true;
}

async function token(fields) {
  const res = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, ...fields }) });
  if (!res.ok) {
    // Only a rejected sign-in ends the session; an outage must not.
    if (res.status === 400 || res.status === 401) {
      save({ spotify: null });
      throw new Error('Spotify signed you out. Connect it again in Settings.');
    }
    throw new Error("Spotify isn't responding right now.");
  }
  const t = await res.json();
  save({ spotify: {
    access: t.access_token,
    refresh: t.refresh_token || store.spotify?.refresh,
    expires: Date.now() + t.expires_in * 1000,
  } });
}

let refreshing = null;
async function accessToken() {
  if (!store.spotify) throw new Error('Spotify is not connected. Connect it in Settings.');
  if (Date.now() > store.spotify.expires - 60000) {
    refreshing ||= token({ grant_type: 'refresh_token', refresh_token: store.spotify.refresh })
      .finally(() => { refreshing = null; });
    await refreshing;
  }
  return store.spotify.access;
}

async function api(path, method = 'GET', body) {
  const access = await accessToken();
  let res;
  try {
    res = await fetch('https://api.spotify.com/v1' + path, {
      method, body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${access}`, ...(body && { 'Content-Type': 'application/json' }) },
    });
  } catch { throw new Error("Couldn't reach Spotify. Check your internet connection."); }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* empty or plain-text reply */ }
  if (res.ok) return data;
  // Spotify answers every request this way for people not in User Management.
  const uninvited = res.status === 403 && /not registered|developer dashboard/i.test(text);
  const reason = data?.error?.reason;
  const message =
    uninvited ? NOT_INVITED :
    reason === 'PREMIUM_REQUIRED' ? 'Spotify only allows this with a Premium account.' :
    res.status === 404 ? NO_DEVICE :
    res.status === 429 ? 'Spotify is getting too many requests. Wait a minute.' :
    "Spotify couldn't do that.";
  throw Object.assign(new Error(message), { status: res.status });
}

const NOT_INVITED = "This Spotify account isn't on Standby's guest list. Ask Charlie to add the email you use for Spotify, or choose to play your own music.";
const NO_DEVICE = 'Spotify has nowhere to play. Open the Spotify app and play a song for a second, then try again.';
const DEMO_SONG = { track: 'Slow Weather', artist: 'The Porch Lights', art: '' };

export async function playlists() {
  if (DEMO) return [{ uri: 'demo:1', name: 'Ad break favorites' }, { uri: 'demo:2', name: 'Sunday kitchen' }];
  const found = await api('/me/playlists?limit=50');
  return (found?.items || []).filter(Boolean).map(p => ({ uri: p.uri, name: p.name }));
}

export async function play() {
  if (DEMO) return { volume: 60 };
  const now = await api('/me/player');
  let device = now?.device;
  if (!device?.id) {
    const list = ((await api('/me/player/devices'))?.devices || []).filter(d => d.id && !d.is_restricted);
    device = list.find(d => d.is_active) || list.find(d => d.id === store.deviceId) || list[0];
    if (!device) throw new Error(NO_DEVICE);
  }
  // Pick the playlist up where the last break left it instead of restarting it.
  const fresh = store.playlist && now?.context?.uri !== store.playlist;
  if (fresh || !now?.is_playing) {
    await api(`/me/player/play?device_id=${encodeURIComponent(device.id)}`, 'PUT',
      fresh ? { context_uri: store.playlist } : undefined);
  }
  save({ deviceId: device.id });
  return { volume: device.supports_volume ? device.volume_percent : null };
}

export async function pause() {
  if (DEMO) return;
  try { await api('/me/player/pause', 'PUT'); }
  catch (e) { if (e.status !== 403 && e.status !== 404) throw e; } // already paused
}

export async function setVolume(percent) {
  if (!DEMO) await api(`/me/player/volume?volume_percent=${percent}`, 'PUT');
}

export async function nowPlaying() {
  if (DEMO) return DEMO_SONG;
  const item = (await api('/me/player'))?.item;
  if (!item) return null;
  const images = item.album?.images || item.images || [];
  return {
    track: item.name,
    artist: item.artists?.map(a => a.name).join(', ') || item.show?.name || '',
    art: images[images.length - 1]?.url || '',
  };
}
