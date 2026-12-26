// 卡片的 HTML 結構；外觀全部交給 /skins/*.css。
import { el } from './dom.js';

const SUITS = [
  ['spade', '♠'],
  ['heart', '♥'],
  ['club', '♣'],
  ['diamond', '♦'],
];

export function cardFace(card, className = '') {
  const [suit, symbol] = SUITS[Math.floor(card.year / 10) % SUITS.length];
  const corner = (position) => {
    const node = el('span', { className: `card-corner ${position}` },
      el('b', { textContent: String(card.year).slice(-2) }),
      el('i', { textContent: `${symbol}\uFE0E` }));
    node.setAttribute('aria-hidden', 'true');
    return node;
  };
  return el('div', { className: `card ${className}`, dataset: { suit }, title: `${card.title}／${card.artist}` },
    corner('top'),
    el('span', { className: 'card-year', textContent: card.year }),
    el('span', { className: 'card-title', textContent: card.title }),
    el('span', { className: 'card-artist', textContent: card.artist }),
    corner('bottom'));
}

export function cardBack() {
  return el('div', { className: 'card back', textContent: '?' });
}
