/** Finds the addresses friends can use to reach this computer. Only the host computer may ask for them. Also tells callers apart for the limits. */
import { spawnSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const VIRTUAL = /vethernet|wsl|virtualbox|vmware|docker|hyper-v|loopback|tailscale|zerotier|vpn|\btap|\btun|bluetooth|utun|bridge|rmnet|ccmni/i; // The last two are a phone's mobile data.
const REAL_WIFI = /wi-?fi|wlan|en0|^(soft)?ap\d/i; // "ap0" is an Android phone's own hotspot.
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** `ifconfig` text -> the same shape as networkInterfaces(). */
export function readIfconfig(text) {
  const found = {};
  let name = null;
  for (const line of text.split('\n')) {
    name = line.match(/^([\w.-]+):/)?.[1] ?? name;
    const address = line.match(/^\s+inet (?:addr:)?([\d.]+)/)?.[1];
    if (name && address) (found[name] ??= []).push({ address, family: 'IPv4', internal: address.startsWith('127.') });
  }
  return found;
}

/** Newer Android versions can refuse the normal question. The `ifconfig` program often still gets an answer. */
function readInterfaces() {
  try {
    return networkInterfaces();
  } catch {
    return readIfconfig(spawnSync('ifconfig', { encoding: 'utf8', timeout: 2000 }).stdout ?? '');
  }
}

/** Best first. Addresses that only exist inside this computer are kept, but marked as unlikely. */
export function listAddresses(interfaces = readInterfaces()) {
  return Object.entries(interfaces)
    .flatMap(([name, nets]) => (nets ?? []).map((net) => ({ name, ...net })))
    .filter((net) => net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.'))
    .map(({ name, address }) => ({ name, address, likely: !VIRTUAL.test(name) }))
    .sort((a, b) => Number(b.likely) - Number(a.likely) || Number(REAL_WIFI.test(b.name)) - Number(REAL_WIFI.test(a.name)));
}

/** What the window says at the start: "localhost" only works on the host itself, so friends need another address. */
export function nearbyMessage(port, addresses = listAddresses()) {
  const likely = addresses.filter((a) => a.likely);
  const links = (likely.length ? likely : addresses).map((a) => `http://${a.address}:${port}`);
  return [
    'Wildpile is running.',
    '',
    'You, on this device:',
    `  http://localhost:${port}`,
    '',
    ...(links.length
      ? [`Friends on the same Wi-Fi or hotspot${links.length > 1 ? ' (try the next if one fails)' : ''}:`, ...links.map((link) => `  ${link}`), '', 'Easier: tap Play, then Invite friends, and let them scan the QR code.']
      : ['Friends can’t join yet: turn on your hotspot or Wi-Fi.', 'Then tap Play and Invite friends to see their address.']),
  ].map((line) => `  ${line}`.trimEnd()).join('\n');
}

/** Who is asking. A forwarded address is only believed behind our own proxy; otherwise anyone could invent one to dodge the limits. */
export function addressOf(req, config) {
  const forwarded = config.trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1)?.trim();
  return forwarded || req.socket.remoteAddress;
}

export const isHostComputer = (req) => LOOPBACK.has(req.socket.remoteAddress);
