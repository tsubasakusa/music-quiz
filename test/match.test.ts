import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMatch } from '../src/match.ts';

test('忽略大小寫、標點、空白、全形與 the', () => {
  assert.ok(isMatch('livin on a prayer', "Livin' On A Prayer"));
  assert.ok(isMatch('KILLERS', 'The Killers'));
  assert.ok(isMatch('ｈｅｙ ｙａ', 'Hey Ya!'));
  assert.ok(isMatch('beyonce', 'Beyoncé'));
  assert.ok(isMatch('guns and roses', 'Guns & Roses'));
});

test('長的英文容許小錯字，短的不行', () => {
  assert.ok(isMatch('Smells Like Teen Sprit', 'Smells Like Teen Spirit'));
  assert.ok(!isMatch('Roor', 'Roar'));
});

test('中日文要完全一致', () => {
  assert.ok(isMatch('晴天', '晴天'));
  assert.ok(!isMatch('陰天', '晴天'));
  assert.ok(!isMatch('はは', 'ばば'));
});

test('接受別名與去掉括號的歌名', () => {
  assert.ok(isMatch('jay chou', '周杰倫', '周董|Jay Chou'));
  assert.ok(isMatch('晴天', '晴天（Live）'));
});

test('空白或只有標點不算答對', () => {
  assert.ok(!isMatch('', '晴天'));
  assert.ok(!isMatch('...', '...'));
});
