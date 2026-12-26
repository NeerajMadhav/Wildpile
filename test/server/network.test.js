import assert from 'node:assert/strict';
import { get } from 'node:http';
import test from 'node:test';
import { listAddresses, nearbyMessage, readIfconfig } from '../../src/server/network.js';
import { wifiText } from '../../src/client/wifi.js';
import { startServer } from '../helpers/phone.js';

const net = (address, internal = false, family = 'IPv4') => ({ address, internal, family });

test('S-105 real Wi-Fi comes first, virtual networks last, unusable ones are hidden', () => {
  const found = listAddresses({
    'vEthernet (WSL)': [net('172.20.0.1')],
    Ethernet: [net('10.0.0.4'), net('fe80::1', false, 'IPv6')],
    'Wi-Fi': [net('192.168.43.20')],
    Broken: [net('169.254.3.3')],
    'Loopback Pseudo-Interface 1': [net('127.0.0.1', true)],
  });
  assert.deepEqual(found.map((a) => a.address), ['192.168.43.20', '10.0.0.4', '172.20.0.1']);
  assert.equal(found.at(-1).likely, false);
  assert.deepEqual(listAddresses({}), [], 'no network at all');
});

test('a phone that hosts offers its hotspot before its mobile data', () => {
  const found = listAddresses({ rmnet_data0: [net('10.20.30.40')], softap0: [net('192.168.43.1')] });
  assert.deepEqual(found.map((a) => [a.address, a.likely]), [['192.168.43.1', true], ['10.20.30.40', false]]);
  const read = readIfconfig('Warning: cannot open /proc/net/dev (Permission denied). Limited output.\nlo: flags=73<UP>  mtu 65536\n        inet 127.0.0.1  netmask 255.0.0.0\nwlan0: flags=4163<UP>  mtu 1500\n        inet 192.168.1.7  netmask 255.255.255.0  broadcast 192.168.1.255\n');
  assert.deepEqual(listAddresses(read).map((a) => a.address), ['192.168.1.7']);
  assert.deepEqual(readIfconfig(''), {});
});

test('the start message gives friends a real address, never localhost', () => {
  const lines = nearbyMessage(4321, [{ address: '192.168.43.1', likely: true }, { address: '10.20.30.40', likely: false }]);
  assert.match(lines, /Friends on the same Wi-Fi or hotspot:\n {4}http:\/\/192\.168\.43\.1:4321/);
  assert.doesNotMatch(lines, /10\.20\.30\.40/, 'mobile data is no use to friends');
  assert.match(nearbyMessage(4321, []), /turn on your hotspot/);
});

test('the host computer can read its addresses', async (t) => {
  const server = await startServer();
  t.after(() => server.stop());
  const info = await (await fetch(`http://127.0.0.1:${server.port}/api/host`)).json();
  assert.equal(info.nearby, true);
  assert.ok(Array.isArray(info.addresses));
  // S-140: a website that points its own name at this computer learns nothing.
  const answer = await new Promise((resolve) => {
    get({ host: '127.0.0.1', port: server.port, path: '/api/host', headers: { Host: 'evil.example' } }, (res) => {
      let body = '';
      res.on('data', (data) => (body += data)).on('end', () => resolve(JSON.parse(body)));
    });
  });
  assert.deepEqual(answer, { nearby: true });
});

test('S-118 Wi-Fi names and passwords with special characters', () => {
  assert.equal(wifiText('Home', 'secret'), 'WIFI:T:WPA;S:Home;P:secret;;');
  assert.equal(wifiText('Caf\u00e9; "5G"', 'a\\b:c,d'), 'WIFI:T:WPA;S:Caf\u00e9\\; \\"5G\\";P:a\\\\b\\:c\\,d;;');
  assert.equal(wifiText('Open', ''), 'WIFI:T:nopass;S:Open;;');
});
