import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore 前端是純 JS
import { fits, insertCard } from '../public/js/rules.js';

const line = [{ year: 1980 }, { year: 1990 }, { year: 1990 }, { year: 2000 }];

test('只有符合前後年代的空隙才算對', () => {
  const slots = (year: number) => [0, 1, 2, 3, 4].filter((slot) => fits(line, slot, year));
  assert.deepEqual(slots(1970), [0]);
  assert.deepEqual(slots(1985), [1]);
  assert.deepEqual(slots(2010), [4]);
});

test('同年放前後都可以', () => {
  const slots = (year: number) => [0, 1, 2, 3, 4].filter((slot) => fits(line, slot, year));
  assert.deepEqual(slots(1980), [0, 1]);
  assert.deepEqual(slots(1990), [1, 2, 3]);
});

test('插入卡片不改動原本的序列', () => {
  assert.deepEqual(insertCard([{ year: 1 }, { year: 3 }], 1, { year: 2 }).map((c: any) => c.year), [1, 2, 3]);
  assert.equal(line.length, 4);
});
