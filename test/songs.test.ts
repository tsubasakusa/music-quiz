import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseImport, parseVideoId } from '../src/songs.ts';

const ID = 'dQw4w9WgXcQ';

test('各種 YouTube 網址', () => {
  for (const url of [
    ID,
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?list=PL1&v=${ID}&t=10s`,
    `https://youtu.be/${ID}?si=abc`,
    `https://music.youtube.com/watch?v=${ID}`,
    `youtube.com/shorts/${ID}`,
  ]) assert.equal(parseVideoId(url), ID, url);
  assert.equal(parseVideoId('https://example.com/watch?v=' + ID), null);
  assert.equal(parseVideoId(ID + 'x'), null);
});

test('有標題列時欄位順序不拘，並支援引號', () => {
  const [row] = parseImport(`年代,歌手,歌名,YouTube 連結,主題,開始秒數\n1999,"A, ""B""",歌,${ID},情歌|搖滾,1:15`);
  assert.equal(row.song?.artist, 'A, "B"');
  assert.equal(row.song?.year, 1999);
  assert.equal(row.song?.startSec, 75);
  assert.deepEqual(row.playlists, ['情歌', '搖滾']);
});

test('沒有標題列的 TSV（試算表貼上）', () => {
  const [row] = parseImport(`https://youtu.be/${ID}\t歌\t人\t2001`);
  assert.equal(row.song?.title, '歌');
  assert.deepEqual(row.playlists, []);
});

test('壞掉的列回報行號與原因，不影響其他列', () => {
  const rows = parseImport(`${ID},歌,人,2001\n\nnope,歌,人,2001\n${ID},歌,人,民國90`);
  assert.deepEqual(rows.map((r) => [r.line, Boolean(r.song)]), [[1, true], [3, false], [4, false]]);
  assert.match(rows[2].error!, /西元/);
});

test('示範歌單每一列都有效且影片不重複', () => {
  const rows = parseImport(readFileSync(new URL('../seed/sample-songs.csv', import.meta.url), 'utf8'));
  assert.deepEqual(rows.filter((r) => r.error), []);
  assert.equal(new Set(rows.map((r) => r.song!.videoId)).size, rows.length);
});
