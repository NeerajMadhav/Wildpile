/** Damaged saved choices must never break a screen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { onlyValid } from '../../src/client/prefs.js';

test('saved choices of the wrong kind are dropped, good ones are kept', () => {
  assert.deepEqual(onlyValid({ name: 5, avatar: -1, sound: 'yes', presets: {}, seenKinds: ['skip'], theme: 'dark', other: 1 }), { seenKinds: ['skip'], theme: 'dark' });
  assert.deepEqual(onlyValid({ name: 'Asha', avatar: 3, sound: false }), { name: 'Asha', avatar: 3, sound: false });
  for (const broken of [null, 'text', 7, ['x']]) assert.deepEqual(onlyValid(broken), {});
});
