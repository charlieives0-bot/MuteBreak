// Everything Standby remembers, in this browser only.
export const DEMO = window.STANDBY_DEMO === true ||
  new URLSearchParams(location.search).has('demo');

const KEY = 'standby.v2';
const defaults = {
  ip: '', tvReady: false, music: '', length: 2,
  playlist: '', playlistName: '', deviceId: '', spotify: null, brk: null,
};

function load() {
  if (DEMO) return { ...defaults, ip: '192.168.1.25', tvReady: true, music: 'spotify' };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) return { ...defaults, ...saved };
    // Carry the TV address over from the first version of the app.
    return { ...defaults, ip: localStorage.getItem('roku_ip') || '' };
  } catch { return { ...defaults }; }
}

export const store = load();

export function save(changes) {
  Object.assign(store, changes);
  if (DEMO) return;
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage blocked */ }
}
