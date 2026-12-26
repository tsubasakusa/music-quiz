// 遊戲流程：選主題 → guess（猜歌）→ place（排年代）→ result（揭曉）→ 下一首 … → 結束
import { cardBack, cardFace } from './card.js';
import { $, el, request } from './dom.js';
import { dryIce, fireworks } from './fx.js';
import { createPlayer } from './player.js';
import { CARDS_TO_WIN, STARTING_TOKENS, fits, insertCard } from './rules.js';

/** 按下播放後這麼久還沒聲音，就當作被瀏覽器擋下 */
const AUTOPLAY_TIMEOUT = 4000;
/** 連續這麼多首播不出來，問題多半不在歌，別再一直換 */
const MAX_FAILURES = 3;

let game;
let player;
let playing = false;
let failures = 0;
let autoplayTimer;

const show = (id) => {
  for (const section of ['lobby', 'game', 'end']) $(section).hidden = section !== id;
  $('hud').hidden = id === 'lobby';
  document.body.dataset.screen = id;
  scrollTo(0, 0);
};

// ---------- 播放 ----------

function onPlaying(isPlaying) {
  playing = isPlaying;
  $('player').classList.toggle('playing', playing);
  $('play').textContent = playing ? '暫停' : '播放';
  if (playing) {
    failures = 0;
    clearTimeout(autoplayTimer);
    $('player').classList.remove('tap-through');
    $('cover-hint').textContent = '';
  }
}

function expectPlayback() {
  clearTimeout(autoplayTimer);
  autoplayTimer = setTimeout(() => {
    $('player').classList.add('tap-through');
    $('cover-hint').textContent = '還沒有聲音嗎？點一下這個畫面的正中央';
  }, AUTOPLAY_TIMEOUT);
}

function onPlayerError() {
  clearTimeout(autoplayTimer);
  if (game?.phase !== 'guess' || game.busy) return;
  failures++;
  if (failures >= MAX_FAILURES) {
    $('cover-hint').textContent = '連續幾首都播不出來，請檢查網路或稍後再試';
  } else if (game.deck.length) {
    nextSong('上一首歌無法播放，已經免費換一首。');
  } else {
    finish();
  }
}

$('play').onclick = () => {
  if (playing) return player.pause();
  player.play();
  expectPlayback();
};

// ---------- 流程 ----------

/** 執行會連線的動作；期間鎖住面板避免重複送出，失敗時把訊息留在面板上。 */
async function submit(action) {
  if (game.busy) return;
  game.busy = true;
  for (const control of $('panel').querySelectorAll('button, input')) control.disabled = true;
  try {
    await action();
    game.busy = false;
  } catch (error) {
    game.busy = false;
    for (const control of $('panel').querySelectorAll('button, input')) control.disabled = false;
    $('panel').querySelector('.error')?.remove();
    $('panel').append(el('p', { className: 'error', role: 'alert', textContent: error.message }));
  }
}

async function startGame(playlist, button) {
  const themes = $('themes').querySelectorAll('button:not(:disabled)');
  themes.forEach((theme) => (theme.disabled = true));
  $('themes').querySelector('.error')?.remove();
  try {
    const [{ first, deck }] = await Promise.all([
      request(`/api/deck${playlist ? `?playlist=${playlist}` : ''}`),
      player ?? createPlayer('yt', { onPlaying, onError: onPlayerError }).then((created) => (player = created)),
    ]);
    game = {
      deck, timeline: [first], tokens: STARTING_TOKENS,
      song: null, slot: null, phase: 'guess', busy: false,
      stats: { rounds: 0, guessed: 0 },
    };
    failures = 0;
    show('game');
    nextSong();
  } catch (error) {
    $('themes').append(el('p', { className: 'error', role: 'alert', textContent: error.message }));
  } finally {
    themes.forEach((theme) => (theme.disabled = false));
    if (!$('lobby').hidden) button.focus();
  }
}

function nextSong(notice = '') {
  if (!game.deck.length) return finish();
  game.song = game.deck.shift();
  game.phase = 'guess';
  game.slot = null;
  $('player').classList.remove('revealed', 'tap-through');
  $('cover-hint').textContent = '';
  onPlaying(false);
  player.load(game.song);
  expectPlayback();
  render();
  renderGuess(notice);
}

function swapSong() {
  if (game.busy || !game.tokens || !game.deck.length) return;
  game.tokens--;
  nextSong('換了一首新的歌。');
}

const submitGuess = (title, artist) =>
  submit(async () => {
    const result = await request(`/api/songs/${game.song.id}/guess`, { method: 'POST', body: { title, artist } });
    game.song.title = result.title;
    game.song.artist = result.artist;
    game.stats.rounds++;
    const correct = result.titleOk && result.artistOk;
    if (correct) {
      game.tokens++;
      game.stats.guessed++;
      fireworks(3);
    }
    game.phase = 'place';
    render();
    renderPlace(result, Boolean(title || artist));
  });

const confirmPlacement = () =>
  submit(async () => {
    const { year } = await request(`/api/songs/${game.song.id}/year`);
    game.song.year = year;
    game.phase = 'result';
    const correct = fits(game.timeline, game.slot, year);
    render(correct);
    if (correct) {
      game.timeline = insertCard(game.timeline, game.slot, game.song);
      renderCounts();
      fireworks(6);
    } else {
      dryIce();
    }
    $('player').classList.add('revealed');
    renderResult(correct);
  });

function finish() {
  const won = game.timeline.length >= CARDS_TO_WIN;
  const { rounds, guessed } = game.stats;
  clearTimeout(autoplayTimer);
  player.stop();
  show('end');
  $('end-title').textContent = won ? '十張歌牌，獲勝！' : '歌單用完了';
  $('end-text').textContent = won
    ? `你聽了 ${rounds} 首歌，猜中 ${guessed} 首，剩下 ${game.tokens} 枚代幣。`
    : `你排好了 ${game.timeline.length} 張歌牌，猜中 ${guessed} 首。再差 ${CARDS_TO_WIN - game.timeline.length} 張就獲勝。`;
  $('end-timeline').replaceChildren(...game.timeline.map((card) => cardFace(card)));
  $('again').focus();
  if (won) fireworks(14);
}

$('again').onclick = () => {
  show('lobby');
  loadThemes();
};

// ---------- 畫面 ----------

function renderCounts() {
  $('card-count').textContent = `${game.timeline.length} / ${CARDS_TO_WIN}`;
  $('token-count').textContent = game.tokens;
}

/** 重畫牌桌。揭曉時 correct 決定那張牌的樣子。 */
function render(correct) {
  renderCounts();
  const { phase, timeline, slot } = game;
  $('table-hint').textContent = {
    guess: '先猜歌，再把它排進來',
    place: slot === null ? '這首歌該放在哪裡？' : '可以改放別的位置，確定後才會揭曉',
    result: '',
  }[phase];

  const items = [];
  for (let i = 0; i <= timeline.length; i++) {
    if (slot === i) items.push(phase === 'result' ? cardFace(game.song, correct ? 'correct' : 'wrong') : cardBack());
    else if (phase === 'place') items.push(slotButton(i));
    if (i < timeline.length) items.push(cardFace(timeline[i]));
  }
  $('timeline').replaceChildren(...items);
  $('timeline').querySelector('.back, .correct, .wrong')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function slotButton(index) {
  const before = game.timeline[index - 1];
  const after = game.timeline[index];
  const place = before && after ? `${before.year} 和 ${after.year} 之間` : before ? `${before.year} 之後` : `${after.year} 之前`;
  const button = el('button', {
    type: 'button', className: 'slot', textContent: '+', title: place,
    onclick: () => {
      if (game.busy) return;
      game.slot = index;
      render();
      $('confirm').disabled = false;
      $('confirm').textContent = `確定放在 ${place}`;
      $('confirm').focus({ preventScroll: true });
    },
  });
  button.setAttribute('aria-label', `放在 ${place}`);
  return button;
}

function renderGuess(notice) {
  const title = el('input', { name: 'title', autocomplete: 'off', maxLength: 200 });
  const artist = el('input', { name: 'artist', autocomplete: 'off', maxLength: 200, placeholder: '合唱要寫出每一位，順序不拘' });
  const form = el('form', {
      onsubmit: (event) => {
        event.preventDefault();
        submitGuess(title.value.trim(), artist.value.trim());
      },
    },
    el('label', {}, '歌名', title),
    el('label', {}, '原唱', artist),
    el('div', { className: 'actions' },
      el('button', { className: 'btn primary', textContent: '送出答案' }),
      el('button', { type: 'button', className: 'btn', textContent: '不猜，直接排', onclick: () => submitGuess('', '') }),
      el('button', {
        type: 'button', className: 'btn', textContent: '換歌（1 枚代幣）', onclick: swapSong,
        disabled: !game.tokens || !game.deck.length,
      })));
  $('panel').replaceChildren(
    el('h2', { className: 'question' },
      el('span', { textContent: `第 ${game.stats.rounds + 1} 題` }), '這是哪首歌？'),
    ...(notice ? [el('p', { className: 'muted', role: 'status', textContent: notice })] : []),
    form,
  );
}

function renderPlace({ titleOk, artistOk }, guessed) {
  const allCorrect = titleOk && artistOk;
  let verdict = '這首歌是';
  if (allCorrect) verdict = '得到一枚代幣。這首歌是';
  else if (titleOk) verdict = '歌名對了，原唱不對。這首歌是';
  else if (artistOk) verdict = '原唱對了，歌名不對。這首歌是';
  else if (guessed) verdict = '沒猜中。這首歌是';
  $('panel').replaceChildren(
    el('div', { role: 'status' },
      allCorrect && el('p', { className: 'telop hit', textContent: '全部猜中！' }),
      el('p', { textContent: verdict })),
    songHeading(),
    el('p', { className: 'muted', textContent: '在下面的牌桌選一個位置，把它排進年代順序。' }),
    el('div', { className: 'actions' },
      el('button', {
        type: 'button', id: 'confirm', className: 'btn primary', textContent: '先選一個位置',
        disabled: true, onclick: confirmPlacement,
      })),
  );
}

function renderResult(correct) {
  const won = game.timeline.length >= CARDS_TO_WIN;
  const next = el('button', {
    type: 'button', className: 'btn primary',
    textContent: won ? '看結果' : game.deck.length ? '下一首' : '結束這局',
    onclick: () => (won ? finish() : nextSong()),
  });
  $('panel').replaceChildren(
    el('h2', { role: 'status', className: `telop ${correct ? 'hit' : 'miss'}` },
      correct ? '排對了！' : '可惜！', el('span', { textContent: `${game.song.year} 年` })),
    songHeading(),
    el('p', { className: 'muted', textContent: correct ? '這張歌牌留在你的序列裡。' : '這張歌牌會被棄掉。' }),
    el('div', { className: 'actions' }, next),
  );
  next.focus({ preventScroll: true });
}

const songHeading = () =>
  el('div', {},
    el('p', { className: 'song-title', textContent: game.song.title }),
    el('p', { textContent: game.song.artist }));

async function loadThemes() {
  try {
    const { playlists, total } = await request('/api/playlists');
    const themes = [{ id: null, name: '全部混在一起', description: '所有主題的歌一起洗牌', count: total }, ...playlists];
    $('themes').replaceChildren(...themes.map(({ id, name, description, count }) => {
      const missing = CARDS_TO_WIN - count;
      return el('button', {
          type: 'button', className: 'theme', disabled: missing > 0,
          onclick: (event) => startGame(id, event.currentTarget),
        },
        el('strong', { textContent: name }),
        description && el('span', { textContent: description }),
        el('span', { textContent: missing > 0 ? `${count} 首，再加 ${missing} 首就能玩` : `${count} 首` }));
    }));
  } catch (error) {
    $('themes').replaceChildren(
      el('p', { className: 'error', role: 'alert', textContent: error.message }),
      el('button', { type: 'button', className: 'btn', textContent: '重新載入', onclick: loadThemes }));
  }
}

loadThemes();
