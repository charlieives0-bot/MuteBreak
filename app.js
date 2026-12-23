import { store, save, DEMO } from './store.js';
import { pressMute, cleanIp, browserProblem } from './roku.js';
import * as spotify from './spotify.js';

const $ = id => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };
const say = (id, text) => { $(id).textContent = text || ''; show(id, !!text); };
const usesSpotify = () => store.music === 'spotify' && spotify.connected();

let busy = false;     // a mute press is on its way; ignore more taps
let ticker, poller;
let wakeLock = null;

// ── Break ───────────────────────────────────────────────────────────
// store.brk is { start, end } while the TV should be muted; end is null when
// the person chose "When I tap". It is saved, so a reload keeps the break.

async function startBreak() {
  if (busy) return;
  busy = true; draw(); clearNotice();
  const brk = { start: Date.now(), end: null };
  if (store.length) brk.end = brk.start + store.length * 60000;
  try {
    await pressMute(store.ip);
  } catch (e) {
    busy = false; draw();
    notice(e.message, [['Check TV settings', openSetup]]);
    return;
  }
  busy = false;
  save({ brk });
  enterBreak();
  if (usesSpotify()) startMusic(brk);
}

async function startMusic(brk) {
  clearNotice();
  try {
    const { volume } = await spotify.play();
    if (store.brk?.start !== brk.start) { await spotify.pause(); return; } // break ended meanwhile
    show('volume-row', volume != null);
    if (volume != null) $('volume').value = volume;
    refreshSong();
  } catch (e) {
    if (store.brk?.start === brk.start) {
      notice(`The TV is muted, but there's no music. ${e.message}`, [['Try the music again', () => startMusic(brk)]]);
    }
  }
}

async function endBreak() {
  if (busy || !store.brk) return;
  busy = true; draw(); clearNotice();
  const music = usesSpotify() ? spotify.pause().catch(e => e) : null;
  try {
    await pressMute(store.ip);
  } catch (e) {
    busy = false;
    // Stop the countdown so it doesn't keep pressing a toggle on its own.
    save({ brk: { ...store.brk, late: true } });
    draw();
    notice(`${e.message} Is the TV still muted?`, [
      ["It's muted, try again", endBreak], ['It has sound', leaveBreak]]);
    return;
  }
  busy = false;
  leaveBreak();
  const problem = await music;
  if (problem instanceof Error) notice(`The TV is back, but the music may still be playing. ${problem.message}`);
}

function enterBreak() {
  clearInterval(ticker); clearInterval(poller);
  ticker = setInterval(tick, 250);
  if (usesSpotify()) { poller = setInterval(refreshSong, 10000); refreshSong(); }
  keepAwake();
  draw();
}

function leaveBreak() {
  clearInterval(ticker); clearInterval(poller);
  wakeLock?.release().catch(() => {}); wakeLock = null;
  save({ brk: null });
  show('playing', false); show('volume-row', false);
  clearNotice(); draw();
}

function tick() {
  const b = store.brk;
  if (!b || busy) return;
  if (b.end && !b.late && Date.now() >= b.end) {
    // If the device was asleep past the end, the TV may already have been
    // unmuted with the remote. Pressing a toggle blind could mute it again.
    if (Date.now() - b.end > 15000) {
      save({ brk: { ...b, late: true } });
      askLate();
    } else { endBreak(); return; }
  }
  drawClock();
}

function askLate() {
  notice('The break ended while Standby was asleep. Is the TV still muted?', [
    ['Yes, bring it back', endBreak],
    ['No, it has sound', () => { if (usesSpotify()) spotify.pause().catch(() => {}); leaveBreak(); }]]);
}

async function flipMute() {
  if (busy) return;
  busy = true; draw();
  try { await pressMute(store.ip); clearNotice(); }
  catch (e) { notice(e.message); }
  busy = false; draw();
}

async function refreshSong() {
  if (!store.brk || document.hidden) return;
  try {
    const song = await spotify.nowPlaying();
    if (!store.brk) return;
    show('playing', !!song);
    if (!song) return;
    $('track').textContent = song.track;
    $('artist').textContent = song.artist;
    show('art', !!song.art);
    if (song.art && $('art').src !== song.art) $('art').src = song.art;
  } catch { /* the next poll tries again */ }
}

async function keepAwake() {
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* unsupported */ }
  if (!store.brk) { wakeLock?.release().catch(() => {}); wakeLock = null; }
}

// ── Remote screen ───────────────────────────────────────────────────
function draw() {
  const on = !!store.brk;
  document.body.classList.toggle('on-break', on);
  $('tv').setAttribute('aria-busy', busy);
  $('action').textContent = on ? (busy ? 'Bringing it back' : 'Bring back the TV')
                               : (busy ? 'Muting' : 'Mute the TV');
  show('clock', on); show('lengths', !on); show('during', on);
  show('add-minute', on && !!store.brk.end && !store.brk.late);
  show('open-setup', !on);
  $('flip').textContent = on ? 'TV still has sound?' : 'TV still muted?';
  if (on) drawClock();
}

const bars = [...document.querySelectorAll('.bars i')];
function drawClock() {
  const b = store.brk;
  if (!b) return;
  const left = b.end ? Math.max(0, b.end - Date.now()) : Date.now() - b.start;
  const s = b.end ? Math.ceil(left / 1000) : Math.floor(left / 1000);
  $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  // The seven bars empty from right to left as the break runs out.
  const full = b.end ? left / (b.end - b.start) * bars.length : bars.length;
  bars.forEach((bar, i) => { bar.style.transform = `scaleY(${Math.min(1, Math.max(0, full - i))})`; });
}

function notice(text, actions = []) {
  say('notice', text);
  $('notice-actions').replaceChildren(...actions.map(([label, run]) => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'secondary'; btn.textContent = label;
    btn.onclick = run;
    return btn;
  }));
  show('notice-actions', actions.length > 0);
  show('flip', !actions.length); // one question at a time
}
const clearNotice = () => notice('');

$('tv').onclick = () => {
  if (!store.brk) startBreak();
  else if (Date.now() - store.brk.start > 600) endBreak(); // ignore an accidental double tap
};
$('flip').onclick = flipMute;
$('open-setup').onclick = () => openSetup();
$('add-minute').onclick = () => {
  if (busy || !store.brk?.end) return;
  save({ brk: { ...store.brk, end: store.brk.end + 60000 } }); drawClock();
};
document.querySelectorAll('[name=length]').forEach(r => {
  r.checked = Number(r.value) === store.length;
  r.onchange = () => save({ length: Number(r.value) });
});
let volumeTimer;
$('volume').oninput = e => {
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => spotify.setVolume(e.target.value).catch(err => notice(err.message)), 250);
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && store.brk) { tick(); if (store.brk) keepAwake(); if (usesSpotify()) refreshSong(); }
});

// ── Setup screen ────────────────────────────────────────────────────
function openSetup() {
  clearNotice();
  show('view-remote', false); show('view-setup', true); show('open-setup', false);
  $('ip').value = store.ip;
  say('browser-warning', browserProblem());
  show('tv-question', false); show('tv-help', false); say('tv-error', '');
  drawSetup();
  if (usesSpotify()) loadPlaylists();
  scrollTo(0, 0);
}

function openRemote() {
  show('view-setup', false); show('view-remote', true);
  draw();
  scrollTo(0, 0);
}

function drawSetup() {
  show('tv-ok', store.tvReady);
  document.querySelectorAll('[name=music]').forEach(r => { r.checked = r.value === store.music; });
  show('spotify-box', store.music === 'spotify');
  show('spotify-connect', !spotify.connected());
  show('spotify-on', spotify.connected());
  const need = !store.tvReady ? 'Test the TV first.' :
    !store.music ? 'Choose your music first.' :
    store.music === 'spotify' && !spotify.connected() ? 'Connect Spotify, or choose to play your own.' : '';
  $('finish').disabled = !!need;
  $('finish-hint').textContent = need;
  show('try-demo', !DEMO);
}

$('ip').oninput = () => {
  if (cleanIp($('ip').value) !== store.ip) save({ tvReady: false });
  show('tv-question', false); drawSetup();
};

$('tv-form').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const ip = cleanIp($('ip').value);
  say('tv-error', ''); show('tv-help', false); show('tv-question', false);
  if (!ip) {
    say('tv-error', 'That is not a home network address. It should be four numbers with dots, like 192.168.1.25.');
    return;
  }
  $('ip').value = ip;
  save({ ip, tvReady: false }); drawSetup();
  busy = true; $('test').disabled = true; $('test').textContent = 'Testing';
  try {
    await pressMute(ip, { patient: true });
    show('tv-question', true); $('heard-yes').focus();
  } catch (err) {
    say('tv-error', err.message); show('tv-help', true);
  }
  busy = false; $('test').disabled = false; $('test').textContent = 'Test mute';
};

$('heard-yes').onclick = async () => {
  if (busy) return;
  busy = true;
  show('tv-question', false);
  save({ tvReady: true }); drawSetup();
  try { await pressMute(store.ip); } // put the sound back
  catch { say('tv-error', "The TV is connected, but the sound didn't come back. Unmute it with your remote."); }
  busy = false;
};
$('heard-no').onclick = () => { show('tv-question', false); show('tv-help', true); };

document.querySelectorAll('[name=music]').forEach(r => {
  r.onchange = () => { save({ music: r.value }); drawSetup(); if (usesSpotify()) loadPlaylists(); };
});
$('spotify-connect').onclick = () => {
  say('spotify-error', '');
  spotify.connect().catch(() => say('spotify-error', "Couldn't open Spotify sign-in. Reload and try again."));
};
$('spotify-off').onclick = () => { spotify.disconnect(); drawSetup(); };

async function loadPlaylists() {
  const list = $('playlist');
  const fill = items => {
    list.replaceChildren(new Option('Whatever I played last', ''), ...items.map(p => new Option(p.name, p.uri)));
    list.value = store.playlist;
  };
  const saved = store.playlist ? [{ name: store.playlistName, uri: store.playlist }] : [];
  fill(saved);
  try {
    const found = await spotify.playlists();
    fill([...saved.filter(s => !found.some(p => p.uri === s.uri)), ...found]);
    say('spotify-error', '');
  } catch (e) { say('spotify-error', e.message); drawSetup(); }
}
$('playlist').onchange = e => save({ playlist: e.target.value, playlistName: e.target.selectedOptions[0].text });
$('finish').onclick = openRemote;
$('try-demo').onclick = () => { location.search = '?demo'; };

// ── Start ───────────────────────────────────────────────────────────
(async () => {
  show('demo-note', DEMO);
  let authError = '', cameBack = false;
  try { cameBack = await spotify.finishConnect(); } catch (e) { authError = e.message; }
  const ready = store.tvReady && (store.music === 'own' || usesSpotify());
  if (store.brk) {
    openRemote(); enterBreak();
    if (store.brk.late) askLate(); else tick();
  } else if (ready && !cameBack && !authError) openRemote();
  else { openSetup(); if (authError) say('spotify-error', authError); }
})();
