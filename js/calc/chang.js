window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.chang = (function () {
  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function headFromSprings(H, M, K1, K2, K4, EI, beta) {
    const denom = K1 * K4 - K2 * K2;
    if (Math.abs(denom) > 1e-18) {
      return {
        y0: (K4 * H - K2 * M) / denom,
        theta0: (-K2 * H + K1 * M) / denom,
      };
    }
    // Hinge: K2 = K4 = 0. y0 from K1; θ0 from free-head Chang (θ = y').
    const y0 = K1 ? H / K1 : 0;
    let theta0 = 0;
    if (EI && beta) {
      theta0 = -H / (2 * EI * beta * beta);
      if (M) theta0 += M / (2 * EI * beta);
    }
    return { y0: y0, theta0: theta0 };
  }

  function headFromRigid(H, M, EI, beta) {
    const twoEI = 2 * EI;
    const b2 = beta * beta;
    const b3 = b2 * beta;
    if (!twoEI || !b3) return { y0: 0, theta0: 0 };
    return {
      y0: (H - beta * M) / (twoEI * b3),
      theta0: (-H + 2 * beta * M) / (twoEI * b2),
    };
  }

  function profile(opts) {
    opts = opts || {};
    const H = num(opts.H, 0);
    const M = num(opts.M, 0);
    const beta = num(opts.beta, 0);
    const EI = num(opts.EI, 0);
    const kH = num(opts.kH, 0);
    const D = num(opts.D, 0);
    const length = Math.max(0, num(opts.length, 0));
    const dz = opts.dz == null || !(Number(opts.dz) > 0) ? 0.5 : Number(opts.dz);

    const hasK =
      Number.isFinite(Number(opts.K1)) &&
      Number.isFinite(Number(opts.K2)) &&
      Number.isFinite(Number(opts.K4));

    const head = hasK
      ? headFromSprings(H, M, Number(opts.K1), Number(opts.K2), Number(opts.K4), EI, beta)
      : headFromRigid(H, M, EI, beta);

    const y0 = head.y0;
    const theta0 = head.theta0;
    const C1 = y0;
    const C2 = beta ? C1 + theta0 / beta : C1;

    const points = [];
    for (let i = 0; ; i++) {
      let z = i * dz;
      if (z >= length - 1e-12) z = length;
      const bz = beta * z;
      const e = Math.exp(-bz);
      const c = Math.cos(bz);
      const s = Math.sin(bz);
      const y = e * (C1 * c + C2 * s);
      const ypp = 2 * beta * beta * e * (C1 * s - C2 * c);
      const yppp = 2 * beta * beta * beta * e * (C1 * (c - s) + C2 * (c + s));
      points.push({
        z: z,
        y: y,
        M: -EI * ypp,
        S: EI * yppp,
        p: kH * D * y,
      });
      if (z >= length) break;
    }

    return { y0: y0, theta0: theta0, points: points };
  }

  return { profile: profile };
})();
