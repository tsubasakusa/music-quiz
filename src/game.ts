// 玩家用的 API。牌組不含答案，猜完、排完才分別拿到歌名與年代。
import { HttpError, json, readBody } from './http.ts';
import { matchArtist, matchTitle } from './match.ts';

/** 一局最多發這麼多首，避免歌單很大時一次全送 */
const DECK_LIMIT = 80;

interface SongRow {
  id: number;
  title: string;
  artist: string;
  title_aliases: string;
  artist_aliases: string;
  year: number;
}

export async function listPlaylists(db: D1Database): Promise<Response> {
  const [playlists, total] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT p.id, p.name, p.description, COUNT(ps.song_id) AS count
       FROM playlists p LEFT JOIN playlist_songs ps ON ps.playlist_id = p.id
       GROUP BY p.id ORDER BY p.id`,
    ),
    db.prepare('SELECT COUNT(*) AS count FROM songs'),
  ]);
  return json({ playlists: playlists.results, total: total.results[0].count });
}

/** 隨機洗牌。第一首直接翻開當起始卡，其餘只給播放需要的資料。 */
export async function dealDeck(db: D1Database, playlist: string | null): Promise<Response> {
  const columns = 's.id, s.video_id AS videoId, s.start_sec AS startSec, s.title, s.artist, s.year';
  const query = playlist
    ? db
        .prepare(
          `SELECT ${columns} FROM songs s JOIN playlist_songs ps ON ps.song_id = s.id
           WHERE ps.playlist_id = ?1 ORDER BY random() LIMIT ${DECK_LIMIT}`,
        )
        .bind(playlist)
    : db.prepare(`SELECT ${columns} FROM songs s ORDER BY random() LIMIT ${DECK_LIMIT}`);

  const { results } = await query.all<{
    id: number; videoId: string; startSec: number; title: string; artist: string; year: number;
  }>();
  if (!results.length) throw new HttpError(404, '這份歌單還沒有歌');
  const [first, ...rest] = results;
  return json({
    first: { id: first.id, title: first.title, artist: first.artist, year: first.year },
    deck: rest.map(({ id, videoId, startSec }) => ({ id, videoId, startSec })),
  });
}

async function findSong(db: D1Database, id: number): Promise<SongRow> {
  const song = await db.prepare('SELECT * FROM songs WHERE id = ?1').bind(id).first<SongRow>();
  if (!song) throw new HttpError(404, '找不到這首歌');
  return song;
}

export async function checkGuess(db: D1Database, id: number, req: Request): Promise<Response> {
  const body = await readBody(req);
  const song = await findSong(db, id);
  return json({
    titleOk: matchTitle(String(body.title ?? ''), song.title, song.title_aliases),
    artistOk: matchArtist(String(body.artist ?? ''), song.artist, song.artist_aliases),
    title: song.title,
    artist: song.artist,
  });
}

export async function revealYear(db: D1Database, id: number): Promise<Response> {
  return json({ year: (await findSong(db, id)).year });
}
