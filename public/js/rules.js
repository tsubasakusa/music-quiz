// 遊戲規則，純函式，不碰畫面。
export const CARDS_TO_WIN = 10;
export const STARTING_TOKENS = 2;

/** 把 year 放進 timeline 的第 slot 個空隙（0 = 最前面）年代是否正確；同年放前後都算對。 */
export function fits(timeline, slot, year) {
  const before = timeline[slot - 1];
  const after = timeline[slot];
  return (!before || before.year <= year) && (!after || year <= after.year);
}

export function insertCard(timeline, slot, card) {
  return [...timeline.slice(0, slot), card, ...timeline.slice(slot)];
}
