window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.kvCoeff = (function () {
  // H24 Ⅳ／基礎の設計（FORUM8 Kui_1）に合わせる。
  // 場所打ち: a = 0.031(L/D) − 0.15 （0.10〜0.80）
  // 既製:     a = 0.014(L/D) + 0.72 （0.50〜2.00）
  function a(pileType, L, D) {
    const ratio = Number(L) / Number(D);
    if (pileType === "cast_in_place_rc") {
      const raw = 0.031 * ratio - 0.15;
      return Math.max(0.1, Math.min(0.8, raw));
    }
    const raw = 0.014 * ratio + 0.72;
    return Math.max(0.5, Math.min(2.0, raw));
  }
  return { a };
})();
