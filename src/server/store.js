/**
 * Saves rooms as files so a restart doesn't lose the game.
 * Writes go to a temporary file first and are then swapped in, so a crash can't leave half a file.
 * Files contain hands and seat keys: they stay on the host and are never served.
 */
import { createHash } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';
import { log } from './log.js';

const SAVE_VERSION = 1;
const checksum = (text) => createHash('sha256').update(text).digest('hex');

/** On Windows a virus scanner can hold a file for a moment, so try a few times before giving up. */
export function replaceFile(from, to, rename = renameSync) {
  for (let tries = 1; ; tries += 1) {
    try {
      return rename(from, to);
    } catch (error) {
      if (tries === 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, tries * 5);
    }
  }
}

export function createStore(dir) {
  const folder = path.join(dir, 'rooms');
  const fileFor = (code) => path.join(folder, `${code}.json`);

  return {
    /** Returns false if saving failed; the game goes on and the host is told. */
    save(code, room) {
      try {
        mkdirSync(folder, { recursive: true });
        const body = JSON.stringify(room);
        const temporary = `${fileFor(code)}.tmp`;
        const handle = openSync(temporary, 'w', 0o600);
        try {
          writeSync(handle, JSON.stringify({ version: SAVE_VERSION, sum: checksum(body), body }));
          fsyncSync(handle);
        } finally {
          closeSync(handle);
        }
        replaceFile(temporary, fileFor(code));
        return true;
      } catch (error) {
        log.error('room could not be saved', { reason: error.code ?? error.message });
        return false;
      }
    },

    /** Every readable room. Damaged or outdated files are skipped and reported, never half-loaded. */
    loadAll() {
      let names;
      try {
        names = readdirSync(folder).filter((name) => name.endsWith('.json'));
      } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
      }
      return names.flatMap((name) => {
        try {
          const { version, sum, body } = JSON.parse(readFileSync(path.join(folder, name), 'utf8'));
          if (version !== SAVE_VERSION || sum !== checksum(body)) throw new Error('damaged or from another version');
          return [JSON.parse(body)];
        } catch (error) {
          log.error('saved room skipped', { reason: error.message });
          return [];
        }
      });
    },

    remove(code) {
      rmSync(fileFor(code), { force: true });
    },
  };
}
