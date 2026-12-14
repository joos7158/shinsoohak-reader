// 실물 도장과 정답 기록은 읽기만 한다. 왕국에서 쓰는 별은 이 기기의 별도 지갑에 남긴다.
(function (root, factory) {
  const model = factory();
  if (typeof module === 'object') module.exports = model;
  else root.StarReward = model;
})(globalThis, () => {
  'use strict';
  const nat = n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000000 ? n : 0;
  const correct = memory => Object.keys(memory || {})
    .filter(k => /^ok[qh]_.+/.test(k) && memory[k] === 1).length;
  function total(stamps, solved) {
    return 120 + 60 * stamps + 40 * solved + 100 * Math.floor(solved / 3);
  }
  function read(data, stamps, solved) {
    let old;
    try { old = typeof data === 'string' ? JSON.parse(data) : data; } catch {}
    // 밤 집계가 늦어져 오늘 도장이 잠시 빠져도 이미 받은 별은 유지한다.
    stamps = Math.max(nat(stamps), nat(old?.stamps));
    solved = Math.max(nat(solved), nat(old?.solved));
    const earned = total(stamps, solved);
    const paid = Math.min(earned, nat(old?.paid));
    return { stamps, solved, paid };
  }
  function balance(w) { return total(w.stamps, w.solved) - w.paid; }
  function claim(w) {
    const amount = balance(w);
    w.paid += amount;
    return amount;
  }
  return { correct, total, read, balance, claim };
});
