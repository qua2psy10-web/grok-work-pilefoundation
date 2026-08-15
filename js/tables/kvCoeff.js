window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.kvCoeff = (function () {
  function a(pileType, L, D) {
    const raw = pileType === "cast_in_place_rc" ? 0.022 * (L / D) + 0.58 : 0.014 * (L / D) + 0.72;
    return Math.max(0.5, Math.min(2.0, raw));
  }
  return { a };
})();
