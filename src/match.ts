// 判斷玩家輸入的歌名／歌手算不算答對。寧可寬鬆：大小寫、標點、空白、小錯字都不計較。

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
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

/** 「晴天 (Live)」也接受「晴天」。 */
function withoutBrackets(text: string): string {
  return text.normalize('NFKC').replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, '');
}

export function isMatch(guess: string, answer: string, aliases = ''): boolean {
  const input = normalize(guess.slice(0, 200));
  if (!input) return false;
  return [answer, withoutBrackets(answer), ...aliases.split('|')]
    .map(normalize)
    .some((target) => target !== '' && editDistance(input, target) <= allowedTypos(target));
}
