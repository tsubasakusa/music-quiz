// 歌曲資料的驗證，以及匯入文字（CSV，或從試算表貼上的 TSV）的解析。

export interface SongInput {
  videoId: string;
  title: string;
  artist: string;
  titleAliases: string;
  artistAliases: string;
  year: number;
  /** null 表示沒填 */
  startSec: number | null;
}

export type RawSong = Partial<Record<keyof SongInput | 'youtube', unknown>>;

export interface ImportRow {
  line: number;
  song?: SongInput;
  playlists: string[];
  error?: string;
}

export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  const match = text.match(
    /^(?:https?:\/\/)?(?:(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/,
  );
  return match?.[1] ?? null;
}

/** 接受 75、75s、1:15 */
function parseSeconds(value: unknown): number | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const match = text.match(/^(?:(\d+):)?(\d+)s?$/);
  if (!match) throw new Error('開始秒數看不懂，請填 75 或 1:15');
  return Number(match[1] ?? 0) * 60 + Number(match[2]);
}

const text = (value: unknown) => String(value ?? '').trim().slice(0, 300);

/** 欄位有問題時丟出可以直接給管理者看的訊息。 */
export function validateSong(raw: RawSong): SongInput {
  const videoId = parseVideoId(text(raw.youtube));
  if (!videoId) throw new Error('YouTube 連結看不懂');
  const title = text(raw.title);
  if (!title) throw new Error('缺少歌名');
  const artist = text(raw.artist);
  if (!artist) throw new Error('缺少歌手');
  const year = Number(text(raw.year));
  if (!Number.isInteger(year) || year < 1000 || year > new Date().getFullYear() + 1) {
    throw new Error('年代要是四位數的西元年');
  }
  return {
    videoId,
    title,
    artist,
    year,
    titleAliases: text(raw.titleAliases),
    artistAliases: text(raw.artistAliases),
    startSec: parseSeconds(raw.startSec),
  };
}

/** 支援引號包住的欄位，裡面可以有分隔符號、換行與 "" 跳脫。 */
export function parseTable(source: string): { line: number; cells: string[] }[] {
  const input = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const separator = input.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;

  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some(Boolean)) rows.push({ line: rowLine, cells });
    cells = [];
    cell = '';
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '\n') line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') cell += input[++i];
      else quoted = false;
    } else if (char === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (char === separator) {
      cells.push(cell.trim());
      cell = '';
    } else if (char === '\n') {
      endRow();
      rowLine = line;
    } else {
      cell += char;
    }
  }
  endRow();
  return rows;
}

type Column = 'youtube' | 'title' | 'artist' | 'year' | 'playlists' | 'startSec' | 'titleAliases' | 'artistAliases';

/** 沒有標題列時就照這個順序讀 */
const DEFAULT_COLUMNS: Column[] = [
  'youtube', 'title', 'artist', 'year', 'playlists', 'startSec', 'titleAliases', 'artistAliases',
];

const HEADER_NAMES: Record<string, Column> = {
  youtube: 'youtube', youtube連結: 'youtube', 連結: 'youtube', 網址: 'youtube', url: 'youtube', link: 'youtube',
  歌名: 'title', 歌曲: 'title', 歌曲名稱: 'title', title: 'title', song: 'title',
  歌手: 'artist', 原唱: 'artist', 歌手名稱: 'artist', artist: 'artist',
  年代: 'year', 年份: 'year', 發行年代: 'year', 發行年份: 'year', year: 'year',
  主題: 'playlists', 歌單: 'playlists', playlist: 'playlists', playlists: 'playlists',
  開始秒數: 'startSec', 開始: 'startSec', start: 'startSec',
  歌名別名: 'titleAliases', title_aliases: 'titleAliases',
  歌手別名: 'artistAliases', artist_aliases: 'artistAliases',
};

export function parseImport(source: string): ImportRow[] {
  const table = parseTable(source);
  if (!table.length) return [];

  const header = table[0].cells.map((name) => HEADER_NAMES[name.toLowerCase().replace(/\s/g, '')]);
  const hasHeader = header.includes('youtube') && header.includes('title');
  const columns = hasHeader ? header : DEFAULT_COLUMNS;

  return table.slice(hasHeader ? 1 : 0).map(({ line, cells }) => {
    const raw: Partial<Record<Column, string>> = {};
    columns.forEach((column, i) => {
      if (column) raw[column] = cells[i] ?? '';
    });
    const playlists = [...new Set((raw.playlists ?? '').split('|').map((name) => name.trim()).filter(Boolean))];
    try {
      return { line, playlists, song: validateSong(raw) };
    } catch (error) {
      return { line, playlists, error: (error as Error).message };
    }
  });
}
