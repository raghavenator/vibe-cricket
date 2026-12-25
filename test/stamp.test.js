import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamped } from '../stamp.js';

test('index.html carries current file versions (run `npm run stamp`)', () => {
  assert.equal(readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), stamped());
});
