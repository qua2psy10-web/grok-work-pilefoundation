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

  function N1(nValue, sigmaVp) {
    const n = Number(nValue);
    const svp = Number(sigmaVp);
    if (!(n >= 0) || !Number.isFinite(svp) || svp + 70 <= 0) return null;
    return (170 * n) / (svp + 70);
  }

  function NaSand(n1, fc) {
    const Fc = Number(fc);
    let c1;
    let c2;
    if (Fc <= 10) {
      c1 = 1;
      c2 = 0;
    } else if (Fc <= 60) {
      c1 = (Fc + 40) / 50;
      c2 = (Fc - 10) / 18;
    } else {
      c1 = Fc / 20 - 1;
      c2 = (Fc - 10) / 18;
    }
    return { Na: c1 * n1 + c2, c1: c1, c2: c2, kind: "fc" };
  }

  function NaGravel(n1, d50) {
    const factor = 1 - 0.36 * (Math.log(Number(d50) / 2) / Math.LN10);
    return { Na: Math.max(0, factor) * n1, c1: factor, c2: 0, kind: "d50" };
  }

  function correctN(opts) {
    opts = opts || {};
    const n1 = N1(opts.nValue, opts.sigmaVp);
    if (n1 == null) return { N1: null, Na: null, kind: null, c1: null, c2: null };
    const d50 = Number(opts.d50_mm);
    if (Number.isFinite(d50) && d50 >= 2) {
      const g = NaGravel(n1, d50);
      return { N1: n1, Na: g.Na, kind: g.kind, c1: g.c1, c2: g.c2 };
    }
    const s = NaSand(n1, opts.fc_pct);
    return { N1: n1, Na: s.Na, kind: s.kind, c1: s.c1, c2: s.c2 };
  }

  function RL(Na) {
    const na = Number(Na);
    if (!(na > 0)) return 0;
    const base = 0.0882 * Math.sqrt(na / 1.7);
    if (na < 14) return base;
    return base + 1.6e-6 * Math.pow(na - 14, 4.5);
  }

  function isTypeII(loadType) {
    return loadType === "seismic_l2_t2";
  }

  function cw(rl, loadType) {
    if (!isTypeII(loadType)) return 1;
    const R = Number(rl);
    if (!(R > 0.1)) return 1;
    if (R <= 0.4) return 3.3 * R + 0.67;
    return 2;
  }

  function rd(z_m) {
    return 1 - 0.015 * Number(z_m);
  }

  function R(Na, loadType) {
    const rl = RL(Na);
    return cw(rl, loadType) * rl;
  }

  return { deFromFL, N1, correctN, RL, cw, rd, R };
})();
