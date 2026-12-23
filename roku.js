// Talks to the Roku over the home network (External Control Protocol, port 8060).
//
// Roku sends no CORS headers, so a page may send it a button press but may not
// read the reply. `no-cors` asks for exactly that. It means a resolved request
// proves only that something answered, so setup asks the person whether the TV
// went quiet. There is also no "is it muted?" query: VolumeMute is a toggle.
import { DEMO } from './store.js';

const TIMEOUT_MS = 5000;

export function cleanIp(text) {
  const ip = text.trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
  const p = ip.split('.').map(Number);
  const valid = /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && p.every(n => n <= 255);
  const home = p[0] === 10 || (p[0] === 192 && p[1] === 168) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31);
  return valid && home ? p.join('.') : null;
}

async function permissionDenied() {
  try {
    return (await navigator.permissions.query({ name: 'local-network' })).state === 'denied';
  } catch { return false; } // browser doesn't have this permission
}

// `patient` leaves time to answer the browser's permission prompt.
export async function pressMute(ip, { patient = false } = {}) {
  if (DEMO) return;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), patient ? 60000 : TIMEOUT_MS);
  try {
    await fetch(`http://${ip}:8060/keypress/VolumeMute`, {
      method: 'POST', mode: 'no-cors', cache: 'no-store', signal: stop.signal,
    });
  } catch {
    if (await permissionDenied()) {
      throw new Error('This browser is blocked from reaching your TV. Open the site settings next to the address bar, allow local network access, then reload.');
    }
    if (stop.signal.aborted) throw new Error(`The TV at ${ip} didn't answer in time.`);
    throw new Error(`Couldn't reach the TV at ${ip}. Check that it's on, on the same Wi-Fi, and still has that address.`);
  } finally { clearTimeout(timer); }
}

// Reaching a plain-http TV from this https page only works in Chromium browsers.
export function browserProblem() {
  if (DEMO || location.protocol !== 'https:') return '';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return "iPhone and iPad browsers don't let a website reach your TV. Open Standby in Chrome on a computer or Android phone.";
  if (!/Chrome\/|Chromium\//.test(ua)) return "This browser may not let a website reach your TV. Chrome or Edge is the safe choice.";
  return '';
}
