import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchArtist, matchTitle } from '../src/match.ts';

test('忽略大小寫、標點、空白、全形與 the', () => {
  assert.ok(matchTitle('livin on a prayer', "Livin' On A Prayer"));
  assert.ok(matchArtist('KILLERS', 'The Killers'));
  assert.ok(matchTitle('ｈｅｙ ｙａ', 'Hey Ya!'));
  assert.ok(matchArtist('beyonce', 'Beyoncé'));
  assert.ok(matchArtist('guns and roses', "Guns N' Roses", 'Guns and Roses'));
});

test('長的英文容許小錯字，短的不行', () => {
  assert.ok(matchTitle('Smells Like Teen Sprit', 'Smells Like Teen Spirit'));
  assert.ok(!matchTitle('Roor', 'Roar'));
});

test('中日文要完全一致', () => {
  assert.ok(matchTitle('晴天', '晴天'));
  assert.ok(!matchTitle('陰天', '晴天'));
  assert.ok(!matchTitle('はは', 'ばば'));
});

test('接受別名與去掉括號的歌名', () => {
  assert.ok(matchArtist('jay chou', '周杰倫', '周董|Jay Chou'));
  assert.ok(matchTitle('晴天', '晴天（Live）'));
});

test('空白或只有標點不算答對', () => {
  assert.ok(!matchTitle('', '晴天'));
  assert.ok(!matchTitle('...', '...'));
});

test('歌手中英文並列時填任一種，常見英文名也通用', () => {
  for (const [guess, answer] of [
    ['bts', 'BTS防彈少年團'], ['防彈少年團', 'BTS防彈少年團'], ['鄧紫棋', 'G.E.M.鄧紫棋'], ['gem', 'G.E.M.鄧紫棋'],
    ['JJ Lin', '林俊傑'], ['呂菱瑄', 'Sophie Lu(呂菱瑄)'], ['阿仍仍', '阿爆（阿仍仍）'], ['飛兒樂團', 'F.I.R.飛兒樂團'],
    ['sun yanzi', '孫燕姿'], ['ozi', 'ØZI'], ['W0LF(S)', 'W0LF(S)五堅情'],
  ]) assert.ok(matchArtist(guess, answer), `${guess} → ${answer}`);
  assert.ok(!matchArtist('Official', 'Official髭男dism'));
  assert.ok(!matchArtist('cp', '九澤CP'));
  assert.ok(!matchArtist('五月天', '周杰倫'));
});

test('合唱要寫出每一位，順序與分隔方式不拘', () => {
  const duet = '周杰倫 & 費玉清';
  for (const guess of [duet, '費玉清、周杰倫', '費玉清 周杰倫', '周杰倫和費玉清', 'jay chou feat. 費玉清', '周董/費玉清']) {
    assert.ok(matchArtist(guess, duet), guess);
  }
  for (const guess of ['周杰倫', '費玉清', '周杰倫 周杰倫', '周杰倫、五月天', '周杰倫、費玉清、五月天']) {
    assert.ok(!matchArtist(guess, duet), guess);
  }
  assert.ok(matchArtist('林俊傑 鄭容和', '鄭容和 & 林俊傑'));
  assert.ok(matchArtist('Anderson Paak, JJ Lin', 'JJ Lin林俊傑 feat. Anderson .Paak'));
  assert.ok(matchArtist('Bradly Cooper, Lady Gaga', 'Lady Gaga & Bradley Cooper'));
  const five = '周杰倫 & 言承旭 & 吳建豪 & 周渝民 & 五月天阿信';
  assert.ok(matchArtist('阿信 周渝民 吳建豪 言承旭 周杰倫', five));
  assert.ok(!matchArtist('阿信 周渝民 吳建豪 言承旭', five));
});

test('歌名中英文並列時填任一種，黏在一起的歌名要完整', () => {
  assert.ok(matchTitle('剃刀', '剃刀 RAZOR'));
  assert.ok(matchTitle('razor', '剃刀 RAZOR'));
  assert.ok(matchTitle('不要放棄', '不要放棄 Aka pisawad（母語版）'));
  assert.ok(matchTitle('midnight beating', 'Midnight Beating Feat. Kalis Liaw'));
  assert.ok(!matchTitle('play', 'PLAY我呸'));
});
