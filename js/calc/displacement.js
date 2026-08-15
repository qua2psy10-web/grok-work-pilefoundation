window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.displacement = (function () {
  const PIVOT_EPS = 1e-12;

  function solve3(A, b) {
    const m = [
      [A[0][0], A[0][1], A[0][2], b[0]],
      [A[1][0], A[1][1], A[1][2], b[1]],
      [A[2][0], A[2][1], A[2][2], b[2]],
    ];

    for (let k = 0; k < 3; k++) {
      let pivotRow = k;
      let pivotAbs = Math.abs(m[k][k]);
      for (let i = k + 1; i < 3; i++) {
        const a = Math.abs(m[i][k]);
        if (a > pivotAbs) {
          pivotAbs = a;
          pivotRow = i;
        }
      }
      if (pivotAbs < PIVOT_EPS) {
        throw new Error("剛性行列が特異です");
      }
      if (pivotRow !== k) {
        const tmp = m[k];
        m[k] = m[pivotRow];
        m[pivotRow] = tmp;
      }
      const diag = m[k][k];
      for (let i = k + 1; i < 3; i++) {
        const f = m[i][k] / diag;
        for (let j = k; j < 4; j++) {
          m[i][j] -= f * m[k][j];
        }
      }
    }

    const x = [0, 0, 0];
    for (let i = 2; i >= 0; i--) {
      if (Math.abs(m[i][i]) < PIVOT_EPS) {
        throw new Error("剛性行列が特異です");
      }
      let s = m[i][3];
      for (let j = i + 1; j < 3; j++) {
        s -= m[i][j] * x[j];
      }
      x[i] = s / m[i][i];
    }
    return x;
  }

  // In-plane 3×3 for a rigid footing. Unknowns [dv, dh, α].
  // X: use node.x with Hx, My.
  // Y: caller maps nodes to { x: node.y } and passes Hy, Mx.
  // Positive Mx compresses +y piles (positive P when x_mapped = +y).
  function solveCase(opts) {
    opts = opts || {};
    const nodes = opts.nodes || [];
    const kv = Number(opts.kv);
    const springs = opts.springs || {};
    const K1 = Number(springs.K1);
    const K2 = Number(springs.K2);
    const K4 = Number(springs.K4);
    const V = Number(opts.V);
    const H = Number(opts.H);
    const M = Number(opts.M);

    let sumKv = 0;
    let sumKvX = 0;
    let sumK1 = 0;
    let sumK2 = 0;
    let sumRot = 0;
    nodes.forEach(function (node) {
      const x = Number(node.x);
      sumKv += kv;
      sumKvX += kv * x;
      sumK1 += K1;
      sumK2 += K2;
      sumRot += kv * x * x + K4;
    });

    const u = solve3(
      [
        [sumKv, 0, sumKvX],
        [0, sumK1, sumK2],
        [sumKvX, sumK2, sumRot],
      ],
      [V, H, M]
    );
    const dv = u[0];
    const dh = u[1];
    const alpha = u[2];

    const piles = nodes.map(function (node) {
      const x = Number(node.x);
      const dvPile = dv + alpha * x;
      return {
        id: node.id,
        x: node.x,
        y: node.y,
        P: kv * dvPile,
        H: K1 * dh + K2 * alpha,
        M: K2 * dh + K4 * alpha,
        dv: dvPile,
        dh: dh,
      };
    });

    const flags = [];
    if (opts.inclination_deg != null && Number(opts.inclination_deg) !== 0) {
      flags.push("斜杭は鉛直として処理（傾斜は未対応）");
    }

    return {
      dv: dv,
      dh: dh,
      rotation: alpha,
      piles: piles,
      flags: flags,
    };
  }

  return { solve3: solve3, solveCase: solveCase };
})();
