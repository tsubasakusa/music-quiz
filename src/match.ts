// 判斷玩家輸入的歌名／歌手算不算答對。寧可寬鬆：大小寫、標點、空白、小錯字都不計較。
// 中英文並列的寫法填其中一種就算對；合唱曲要寫出每一位歌手，順序不拘。
import { ARTIST_NAMES } from './artists.ts';

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1') // é → e，但保留日文濁音
    .normalize('NFC')
    .replace(/&/g, 'and')
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** 只有拼音文字容許錯字；中日文差一個字通常就是另一首歌。 */
function allowedTypos(answer: string): number {
  if (!/^[\p{Script=Latin}\p{N}]+$/u.test(answer)) return 0;
  return answer.length >= 10 ? 2 : answer.length >= 5 ? 1 : 0;
}

/** 「晴天 (Live)」也接受「晴天」，「Midnight Beating feat. …」也接受「Midnight Beating」。 */
function mainTitle(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, ' ')
    .replace(/\s(?:feat|ft)\.?\s.*$/i, '')
    .trim();
}

const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー';
const CJK_THEN_OTHER = new RegExp(`^([${CJK}][^\\p{Script=Latin}]*?)(\\s*)([^${CJK}]+)$`, 'u');
const OTHER_THEN_CJK = new RegExp(`^([^${CJK}]+?)(\\s*)([${CJK}][^\\p{Script=Latin}]*)$`, 'u');

/** 把「BTS防彈少年團」「剃刀 RAZOR」拆成兩種寫法；交錯超過一次的（Official髭男dism）不拆。 */
function bilingualParts(text: string, needsSpace: boolean): string[] {
  const match = text.match(CJK_THEN_OTHER) ?? text.match(OTHER_THEN_CJK);
  if (!match || (needsSpace && !match[2])) return [];
  // 太短的片段（九澤CP 的 CP）猜中不算數
  return [match[1], match[3]].filter((part) => {
    const text = normalize(part);
    return text.length >= (/^[a-z0-9]+$/.test(text) ? 3 : 2);
  });
}

function matchesAny(input: string, targets: string[]): boolean {
  return targets
    .map(normalize)
    .some((target) => target !== '' && editDistance(input, target) <= allowedTypos(target));
}

const clean = (guess: string) => guess.slice(0, 200);

export function matchTitle(guess: string, answer: string, aliases = ''): boolean {
  const input = normalize(clean(guess));
  if (!input) return false;
  const main = mainTitle(answer);
  return matchesAny(input, [answer, main, ...bilingualParts(main, true), ...aliases.split('|')]);
}

const KNOWN_NAMES = new Map(ARTIST_NAMES.flatMap((names) => names.map((name) => [normalize(name), names] as const)));

/** 一位歌手所有可接受的寫法 */
function namesOf(artist: string): string[] {
  const text = artist.normalize('NFKC').trim();
  const brackets = text.match(/^(.+?)\s*\((.{2,})\)$/);
  const names = [text, ...(brackets ? [brackets[1], brackets[2]] : bilingualParts(text, false))];
  return [...new Set([...names, ...names.flatMap((name) => KNOWN_NAMES.get(normalize(name)) ?? [])])];
}

const ANSWER_SEPARATOR = /\s*&\s*|\s+(?:feat|ft)\.?\s+/i;
const GUESS_SEPARATOR = /[&,、+;\/]|\s(?:feat|ft|and|with|x)\.?\s/i;

/** 每位歌手都要對到一段輸入，不能多也不能少。 */
function matchEach(inputs: string[], members: string[][]): boolean {
  if (inputs.length !== members.length) return false;
  if (!members.length) return true;
  const [names, ...rest] = members;
  return inputs.some((input, i) => matchesAny(input, names) && matchEach(inputs.filter((_, j) => j !== i), rest));
}

/** 玩家只用空白、「和」或什麼都沒用來分隔時，直接從整串文字逐一扣掉歌手名。 */
function consumeEach(input: string, members: string[][]): boolean {
  if (!members.length) return input === '';
  const starts = [input, input.replace(/^(?:和|與|跟|and|feat|ft|x)/, '')];
  return members.some((names, i) =>
    names.map(normalize).some((name) =>
      starts.some((text) => name && text.startsWith(name) && consumeEach(text.slice(name.length), members.filter((_, j) => j !== i)))));
}

export function matchArtist(guess: string, answer: string, aliases = ''): boolean {
  const input = normalize(clean(guess));
  if (!input) return false;
  return [answer, ...aliases.split('|')].filter(Boolean).some((accepted) => {
    const members = accepted.normalize('NFKC').split(ANSWER_SEPARATOR).map(namesOf);
    if (matchesAny(input, members.length === 1 ? members[0] : [accepted])) return true;
    if (members.length === 1) return false;
    const inputs = clean(guess).normalize('NFKC').split(GUESS_SEPARATOR).map(normalize).filter(Boolean);
    return matchEach(inputs, members) || consumeEach(input, members);
  });
}
