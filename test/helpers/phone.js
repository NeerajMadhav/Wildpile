/** A pretend phone: a real WebSocket client that keeps its view the way the real screens do. */
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { readConfig } from '../../src/server/config.js';
import { attachLive } from '../../src/server/live.js';

export async function startServer({ env = {}, dataDir = mkdtempSync(path.join(tmpdir(), 'wildpile-')), now, port = 0 } = {}) {
  const config = { ...readConfig([], { WILDPILE_FAST_START: '1', ...env }), dataDir };
  const server = createServer((req, res) => live.handleRequest(req, res) || res.writeHead(404).end());
  const live = attachLive(server, config, { now });
  server.on('upgrade', (req, socket, head) => live.handleUpgrade(req, socket, head) || socket.destroy());
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    live, dataDir, port: server.address().port,
    async stop() {
      live.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

let counter = 0;

export async function openPhone(port, { origin = `http://127.0.0.1:${port}`, headers } = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin, headers });
  const phone = { socket, view: {}, inbox: [], events: [], device: `device-${(counter += 1)}`, me: null };
  const waiting = [];

  socket.on('message', (data) => {
    const message = JSON.parse(data);
    phone.inbox.push(message);
    if (message.type === 'welcome') Object.assign(phone, { me: message.you, code: message.code, key: message.key });
    if (message.type === 'state') {
      Object.assign(phone.view, message.changed);
      phone.events.push(...message.events);
    }
    for (const item of [...waiting]) {
      if (!item.check(message, phone)) continue;
      waiting.splice(waiting.indexOf(item), 1);
      clearTimeout(item.timer);
      item.resolve(message);
    }
  });

  phone.until = (check, what = 'message', ms = 3000) =>
    new Promise((resolve, reject) => {
      const item = { check, resolve, timer: setTimeout(() => reject(new Error(`no ${what} within ${ms} ms`)), ms) };
      waiting.push(item);
    });
  phone.raw = (text) => socket.send(text);
  /** Sends a request and resolves with its ack, or rejects with the server's error. */
  phone.ask = async (type, fields = {}, id = `m${(counter += 1)}`) => {
    const answer = phone.until((m) => (m.type === 'ack' || m.type === 'error') && m.id === id, `answer to ${type}`);
    socket.send(JSON.stringify({ v: 3, id, type, ...fields }));
    const message = await answer;
    if (message.type === 'error') throw Object.assign(new Error(message.message), { code: message.code });
    return message;
  };
  phone.act = (type, fields = {}, id) => phone.ask('action', { action: { type, ...fields } }, id);
  phone.close = () => new Promise((resolve) => {
    if (socket.readyState === socket.CLOSED) return resolve();
    socket.once('close', resolve);
    return socket.terminate();
  });

  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  return phone;
}

export async function openRoom(server, names, setup) {
  const phones = [];
  for (const [i, name] of names.entries()) {
    const phone = await openPhone(server.port);
    const who = { name, avatar: i % 12, device: phone.device };
    if (i === 0) await phone.ask('create', who);
    else await phone.ask('join', { ...who, code: phones[0].code });
    phones.push(phone);
  }
  if (setup) await phones[0].ask('setup', setup);
  return phones;
}

export async function startRound(phones) {
  const ready = phones.map((p) => p.until((m) => m.changed?.game, 'the deal'));
  await phones[0].ask('start');
  await Promise.all(ready);
}

/** Lets messages already on their way arrive. */
export const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
