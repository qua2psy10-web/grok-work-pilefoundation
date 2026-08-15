window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.liquefaction = (function () {
  function deFromFL(FL, overrides) {
    if (overrides && typeof overrides.deFromFL === "function") {
      return overrides.deFromFL(FL);
    }
    if (!Number.isFinite(FL)) return 1;
    if (FL > 1.0) return 1.0;
    if (FL > 0.6) return 2 / 3;
    return 1 / 3;
  }

  return { deFromFL };
})();
