// music-quiz.chouna.app
//   靜態檔案  public/（/ 是遊戲，/admin 是後台）
//   GET  /api/playlists            主題清單
//   GET  /api/deck?playlist=ID     洗一副牌；不帶 playlist 就用全部的歌
//   POST /api/songs/:id/guess      比對歌名與歌手
//   GET  /api/songs/:id/year       排好位置後看年代
//   *    /api/admin/...            後台，需要 Authorization: Bearer <ADMIN_KEY>
import { adminData, importSongs, remove, savePlaylist, saveSong } from './admin.ts';
import { checkGuess, dealDeck, listPlaylists, revealYear } from './game.ts';
import { HttpError, json } from './http.ts';

interface Env {
  DB: D1Database;
  ADMIN_KEY?: string;
}

async function isAdmin(req: Request, key: string | undefined): Promise<boolean> {
  if (!key) return false;
  const digest = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const [given, expected] = await Promise.all([
    digest(req.headers.get('authorization') ?? ''),
    digest(`Bearer ${key}`),
  ]);
  return crypto.subtle.timingSafeEqual(given, expected);
}

async function routeAdmin(req: Request, db: D1Database, path: string): Promise<Response> {
  if (path === 'data' && req.method === 'GET') return adminData(db);
  if (path === 'import' && req.method === 'POST') return importSongs(db, req);

  const match = path.match(/^(songs|playlists)(?:\/(\d+))?$/);
  if (match) {
    const table = match[1] as 'songs' | 'playlists';
    const id = match[2] ? Number(match[2]) : null;
    if (id && req.method === 'DELETE') return remove(db, table, id);
    if (req.method === (id ? 'PUT' : 'POST')) {
      return table === 'songs' ? saveSong(db, id, req) : savePlaylist(db, id, req);
    }
  }
  throw new HttpError(404, '沒有這個功能');
}

async function route(req: Request, env: Env): Promise<Response> {
  const { pathname, searchParams } = new URL(req.url);
  if (pathname.startsWith('/api/admin/')) {
    if (!(await isAdmin(req, env.ADMIN_KEY))) throw new HttpError(401, '管理金鑰不正確');
    return routeAdmin(req, env.DB, pathname.slice('/api/admin/'.length));
  }
  if (req.method === 'GET' && pathname === '/api/playlists') return listPlaylists(env.DB);
  if (req.method === 'GET' && pathname === '/api/deck') return dealDeck(env.DB, searchParams.get('playlist'));

  const song = pathname.match(/^\/api\/songs\/(\d+)\/(guess|year)$/);
  if (song?.[2] === 'guess' && req.method === 'POST') return checkGuess(env.DB, Number(song[1]), req);
  if (song?.[2] === 'year' && req.method === 'GET') return revealYear(env.DB, Number(song[1]));
  throw new HttpError(404, '找不到這個頁面');
}

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: '伺服器出了點問題，請再試一次' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
