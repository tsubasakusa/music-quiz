// 後台 API。呼叫前已在 index.ts 驗過 ADMIN_KEY。
import { HttpError, json, readBody } from './http.ts';
import { parseImport, validateSong, type SongInput } from './songs.ts';

const IMPORT_LIMIT = 1000;

export async function adminData(db: D1Database): Promise<Response> {
  const [songs, playlists] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT s.id, s.video_id AS videoId, s.title, s.artist, s.year, s.start_sec AS startSec,
              s.title_aliases AS titleAliases, s.artist_aliases AS artistAliases,
              (SELECT json_group_array(playlist_id) FROM playlist_songs WHERE song_id = s.id) AS playlistIds
       FROM songs s ORDER BY s.id DESC`,
    ),
    db.prepare('SELECT id, name, description FROM playlists ORDER BY id'),
  ]);
  return json({
    songs: songs.results.map((song) => ({ ...song, playlistIds: JSON.parse(song.playlistIds as string) })),
    playlists: playlists.results,
  });
}

function parseSong(body: Record<string, unknown>): SongInput {
  try {
    return validateSong(body);
  } catch (error) {
    throw new HttpError(400, (error as Error).message);
  }
}

export async function saveSong(db: D1Database, id: number | null, req: Request): Promise<Response> {
  const body = await readBody(req);
  const song = parseSong(body);
  const playlistIds = JSON.stringify(Array.isArray(body.playlistIds) ? body.playlistIds.map(Number) : []);

  const duplicate = await db
    .prepare('SELECT id, title FROM songs WHERE video_id = ?1 AND id IS NOT ?2')
    .bind(song.videoId, id)
    .first<{ title: string }>();
  if (duplicate) throw new HttpError(409, `這支影片已經是「${duplicate.title}」了`);

  const values = [
    song.videoId, song.title, song.artist, song.titleAliases, song.artistAliases, song.year, song.startSec ?? 0,
  ];
  const write = id
    ? db
        .prepare(
          `UPDATE songs SET video_id = ?1, title = ?2, artist = ?3, title_aliases = ?4,
                  artist_aliases = ?5, year = ?6, start_sec = ?7 WHERE id = ?8`,
        )
        .bind(...values, id)
    : db
        .prepare(
          `INSERT INTO songs (video_id, title, artist, title_aliases, artist_aliases, year, start_sec)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        )
        .bind(...values);

  const [result] = await db.batch([
    write,
    db.prepare('DELETE FROM playlist_songs WHERE song_id = (SELECT id FROM songs WHERE video_id = ?1)').bind(song.videoId),
    db
      .prepare(
        `INSERT INTO playlist_songs (playlist_id, song_id)
         SELECT p.id, s.id FROM playlists p JOIN songs s ON s.video_id = ?1
         WHERE p.id IN (SELECT value FROM json_each(?2))`,
      )
      .bind(song.videoId, playlistIds),
  ]);
  if (!result.meta.changes) throw new HttpError(404, '找不到這首歌');
  return json({ ok: true });
}

export async function savePlaylist(db: D1Database, id: number | null, req: Request): Promise<Response> {
  const body = await readBody(req);
  const name = String(body.name ?? '').trim().slice(0, 60);
  const description = String(body.description ?? '').trim().slice(0, 200);
  if (!name) throw new HttpError(400, '缺少歌單名稱');
  if (name.includes('|')) throw new HttpError(400, '歌單名稱不能有 | 符號');

  const duplicate = await db
    .prepare('SELECT id FROM playlists WHERE name = ?1 AND id IS NOT ?2')
    .bind(name, id)
    .first();
  if (duplicate) throw new HttpError(409, `已經有「${name}」這份歌單了`);

  const result = id
    ? await db.prepare('UPDATE playlists SET name = ?1, description = ?2 WHERE id = ?3').bind(name, description, id).run()
    : await db.prepare('INSERT INTO playlists (name, description) VALUES (?1, ?2)').bind(name, description).run();
  if (!result.meta.changes) throw new HttpError(404, '找不到這份歌單');
  return json({ ok: true });
}

export async function remove(db: D1Database, table: 'songs' | 'playlists', id: number): Promise<Response> {
  await db.prepare(`DELETE FROM ${table} WHERE id = ?1`).bind(id).run();
  return json({ ok: true });
}

/**
 * 匯入歌單。dryRun 時只回傳解析結果。已存在的影片會更新，別名與開始秒數沒填就保留原值。
 * 整批資料用 json_each 一次寫入，因為 D1 限制每個請求的查詢次數。
 */
export async function importSongs(db: D1Database, req: Request): Promise<Response> {
  const body = await readBody(req);
  const rows = parseImport(String(body.text ?? ''));
  if (rows.length > IMPORT_LIMIT) throw new HttpError(400, `一次最多匯入 ${IMPORT_LIMIT} 首`);
  if (body.dryRun) return json({ rows });

  const extra = String(body.playlist ?? '').trim();
  const valid = rows.flatMap(({ song, playlists }) =>
    song ? [{ ...song, playlists: extra ? [...new Set([...playlists, extra])] : playlists }] : [],
  );
  if (!valid.length) throw new HttpError(400, '沒有可以匯入的歌');

  const data = JSON.stringify(valid);
  await db.batch([
    db
      .prepare(
        `INSERT INTO songs (video_id, title, artist, title_aliases, artist_aliases, year, start_sec)
         SELECT value ->> 'videoId', value ->> 'title', value ->> 'artist', value ->> 'titleAliases',
                value ->> 'artistAliases', value ->> 'year', COALESCE(value ->> 'startSec', 0)
         FROM json_each(?1) WHERE true
         ON CONFLICT (video_id) DO UPDATE SET
           title = excluded.title, artist = excluded.artist, year = excluded.year,
           title_aliases = COALESCE(NULLIF(excluded.title_aliases, ''), title_aliases),
           artist_aliases = COALESCE(NULLIF(excluded.artist_aliases, ''), artist_aliases),
           start_sec = COALESCE(NULLIF(excluded.start_sec, 0), start_sec)`,
      )
      .bind(data),
    db
      .prepare(
        `INSERT OR IGNORE INTO playlists (name)
         SELECT DISTINCT p.value FROM json_each(?1) r, json_each(r.value, '$.playlists') p`,
      )
      .bind(data),
    db
      .prepare(
        `INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id)
         SELECT pl.id, s.id FROM json_each(?1) r, json_each(r.value, '$.playlists') p
         JOIN playlists pl ON pl.name = p.value
         JOIN songs s ON s.video_id = r.value ->> 'videoId'`,
      )
      .bind(data),
  ]);
  return json({ imported: valid.length, skipped: rows.length - valid.length });
}
