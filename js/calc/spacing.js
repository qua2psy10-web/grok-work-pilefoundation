window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.spacing = (function () {
  function threshold() {
    const t = window.PileFoundation.tables.spacing;
    return t && Number.isFinite(t.minRatio) ? t.minRatio : 2.5;
  }

  function check(opts) {
    opts = opts || {};
    const sx = Number(opts.spacingX_m);
    const sy = Number(opts.spacingY_m);
    const D = Number(opts.diameter_m);
    const limit = threshold();
    const ratio = Math.min(sx, sy) / D;
    return {
      ok: ratio + 1e-12 >= limit,
      ratio: ratio,
      threshold: limit,
    };
  }

  return { check: check };
})();
