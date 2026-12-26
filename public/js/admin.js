import { $, el, request } from './dom.js';

const KEY = 'music-quiz-admin-key';
let songs = [];
let playlists = [];

const api = (path, options) =>
  request(`/api/admin/${path}`, { ...options, headers: { authorization: `Bearer ${sessionStorage.getItem(KEY)}` } });

// ---------- 登入 ----------

function showLogin(message = '') {
  sessionStorage.removeItem(KEY);
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  $('login').hidden = false;
  $('app').hidden = $('logout').hidden = true;
  $('login-error').textContent = message;
  $('key').focus();
}

async function refresh() {
  try {
    ({ songs, playlists } = await api('data'));
  } catch (error) {
    return showLogin(error.message);
  }
  $('login').hidden = true;
  $('app').hidden = $('logout').hidden = false;
  renderPlaylists();
  renderSongs();
}

$('login').onsubmit = (event) => {
  event.preventDefault();
  // 標頭只能放 ASCII，先編碼會讓錯誤的金鑰變成一般的「不正確」
  sessionStorage.setItem(KEY, encodeURI($('key').value.trim()));
  $('key').value = '';
  refresh();
};
$('logout').onclick = () => showLogin();

// ---------- 共用 ----------

const linkButton = (text, onclick, danger) =>
  el('button', { type: 'button', className: `link${danger ? ' danger' : ''}`, textContent: text, onclick });

/** 綁定對話框表單：送出時鎖按鈕、顯示錯誤；save 回傳 false 表示先不要關。 */
function bindForm(form, save) {
  const dialog = form.closest('dialog');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('.primary');
    const error = form.querySelector('.error');
    error.textContent = '';
    button.disabled = true;
    try {
      if ((await save(new FormData(form))) !== false) {
        dialog.close();
        await refresh();
      }
    } catch (failure) {
      if (failure.status === 401) showLogin(failure.message);
      else error.textContent = failure.message;
    } finally {
      button.disabled = false;
    }
  };
  form.querySelector('[data-close]').onclick = () => dialog.close();
}

async function removeItem(path, question) {
  if (!confirm(question)) return;
  try {
    await api(path, { method: 'DELETE' });
    await refresh();
  } catch (error) {
    alert(error.message);
  }
}

// ---------- 歌單 ----------

let editingPlaylist = null;

function renderPlaylists() {
  const count = (id) => songs.filter((song) => song.playlistIds.includes(id)).length;
  $('playlists').replaceChildren(
    ...(playlists.length ? [] : [el('li', { className: 'muted', textContent: '還沒有歌單。新增一份，或在匯入時填「主題」欄。' })]),
    ...playlists.map((playlist) =>
      el('li', {},
        el('div', { className: 'grow' },
          el('strong', { textContent: playlist.name }),
          el('span', { className: 'muted', textContent: `　${count(playlist.id)} 首　${playlist.description}` })),
        linkButton('編輯', () => openPlaylist(playlist)),
        linkButton('刪除', () => removeItem(`playlists/${playlist.id}`, `刪除歌單「${playlist.name}」？裡面的歌會留在歌曲清單。`), true))),
  );
  $('playlist-names').replaceChildren(...playlists.map(({ name }) => el('option', { value: name })));
  const selected = $('filter').value;
  $('filter').replaceChildren(
    el('option', { value: '', textContent: '全部' }),
    el('option', { value: 'none', textContent: '不在任何歌單' }),
    ...playlists.map(({ id, name }) => el('option', { value: id, textContent: name })));
  $('filter').value = selected;
  if ($('filter').selectedIndex < 0) $('filter').value = '';
}

function openPlaylist(playlist) {
  editingPlaylist = playlist;
  const form = $('playlist-form');
  form.reset();
  form.querySelector('.error').textContent = '';
  form.elements.name.value = playlist?.name ?? '';
  form.elements.description.value = playlist?.description ?? '';
  $('playlist-dialog-title').textContent = playlist ? '編輯歌單' : '新增歌單';
  $('playlist-dialog').showModal();
}

$('new-playlist').onclick = () => openPlaylist(null);
bindForm($('playlist-form'), (data) =>
  api(editingPlaylist ? `playlists/${editingPlaylist.id}` : 'playlists', {
    method: editingPlaylist ? 'PUT' : 'POST',
    body: Object.fromEntries(data),
  }));

// ---------- 歌曲 ----------

let editingSong = null;

function renderSongs() {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const filter = $('filter').value;
  const names = new Map(playlists.map(({ id, name }) => [id, name]));
  const visible = songs.filter((song) => {
    const haystack = `${song.title} ${song.artist} ${song.year} ${song.titleAliases} ${song.artistAliases}`.toLowerCase();
    if (!words.every((word) => haystack.includes(word))) return false;
    if (filter === 'none') return !song.playlistIds.length;
    return !filter || song.playlistIds.includes(Number(filter));
  });
  $('song-count').textContent = visible.length === songs.length ? `共 ${songs.length} 首` : `${visible.length} 首，共 ${songs.length} 首`;
  $('songs').replaceChildren(...visible.map((song) =>
    el('tr', {},
      el('td', { textContent: song.year }),
      el('td', { textContent: song.title }),
      el('td', { textContent: song.artist }),
      el('td', { className: 'muted', textContent: song.playlistIds.map((id) => names.get(id)).join('、') }),
      el('td', { className: 'row-actions' },
        linkButton('編輯', () => openSong(song)),
        linkButton('刪除', () => removeItem(`songs/${song.id}`, `刪除「${song.title}」？`), true)))));
}

$('search').oninput = renderSongs;
$('filter').onchange = renderSongs;

function clearPreview() {
  $('preview').replaceChildren();
  $('preview').hidden = true;
}

function openSong(song) {
  editingSong = song;
  const form = $('song-form');
  form.reset();
  form.querySelector('.error').textContent = '';
  clearPreview();
  if (song) {
    for (const name of ['title', 'artist', 'year', 'startSec', 'titleAliases', 'artistAliases']) {
      form.elements[name].value = song[name];
    }
    form.elements.youtube.value = `https://youtu.be/${song.videoId}`;
  }
  const checked = song?.playlistIds ?? [Number($('filter').value)];
  $('song-playlists').replaceChildren(
    ...(playlists.length ? [] : [el('span', { className: 'muted', textContent: '還沒有歌單' })]),
    ...playlists.map(({ id, name }) =>
      el('label', {}, el('input', { type: 'checkbox', name: 'playlistIds', value: id, checked: checked.includes(id) }), name)));
  $('song-dialog-title').textContent = song ? '編輯歌曲' : '新增歌曲';
  $('song-dialog').showModal();
}

$('new-song').onclick = () => openSong(null);
$('song-dialog').onclose = clearPreview;
$('preview-button').onclick = () => {
  const form = $('song-form');
  const id = form.elements.youtube.value.match(/(?:^|v=|\/)([\w-]{11})(?=$|[?&#])/)?.[1];
  form.querySelector('.error').textContent = id ? '' : 'YouTube 連結看不懂';
  if (!id) return clearPreview();
  const [seconds = 0, minutes = 0] = form.elements.startSec.value.split(':').reverse().map((part) => parseInt(part, 10) || 0);
  $('preview').replaceChildren(el('iframe', {
    src: `https://www.youtube.com/embed/${id}?autoplay=1&start=${minutes * 60 + seconds}`,
    allow: 'autoplay; encrypted-media', title: '試播',
  }));
  $('preview').hidden = false;
};

bindForm($('song-form'), (data) =>
  api(editingSong ? `songs/${editingSong.id}` : 'songs', {
    method: editingSong ? 'PUT' : 'POST',
    body: { ...Object.fromEntries(data), playlistIds: data.getAll('playlistIds').map(Number) },
  }));

// ---------- 匯入：先檢查，再按一次才寫入 ----------

let checked = false;

function resetCheck() {
  checked = false;
  $('import-preview').replaceChildren();
  $('import-submit').textContent = '檢查內容';
}

$('open-import').onclick = () => {
  $('import-form').reset();
  $('import-form').querySelector('.error').textContent = '';
  resetCheck();
  $('import-dialog').showModal();
};

$('import-form').elements.text.oninput = resetCheck;
$('import-file').onchange = async ({ target }) => {
  if (!target.files[0]) return;
  $('import-form').elements.text.value = await target.files[0].text();
  resetCheck();
};

bindForm($('import-form'), async (data) => {
  const body = { text: data.get('text'), playlist: data.get('playlist') };
  if (checked) return void (await api('import', { method: 'POST', body }));

  const { rows } = await api('import', { method: 'POST', body: { ...body, dryRun: true } });
  const valid = rows.filter((row) => row.song);
  const known = new Set(songs.map((song) => song.videoId));
  $('import-preview').replaceChildren(
    el('p', { textContent: `可以匯入 ${valid.length} 首，${rows.length - valid.length} 列有問題會略過。` }),
    el('table', {}, el('tbody', {},
      ...[...rows].sort((a, b) => Boolean(b.error) - Boolean(a.error)).map(({ line, song, playlists: names, error }) =>
        el('tr', {},
          el('td', { className: 'muted', textContent: `第 ${line} 列` }),
          ...(error
            ? [el('td', { className: 'error', colSpan: 4, textContent: error })]
            : [song.year, song.title, song.artist, `${names.join('、')}${known.has(song.videoId) ? '（更新）' : ''}`]
                .map((textContent) => el('td', { textContent }))))))),
  );
  checked = valid.length > 0;
  if (checked) $('import-submit').textContent = `匯入 ${valid.length} 首`;
  return false;
});

if (sessionStorage.getItem(KEY)) refresh();
else showLogin();
