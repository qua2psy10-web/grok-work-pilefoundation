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

  function solveN(A, b) {
    const n = b.length;
    const m = [];
    for (let i = 0; i < n; i++) {
      m[i] = A[i].slice();
      m[i].push(b[i]);
    }
    for (let k = 0; k < n; k++) {
      let pivotRow = k;
      let pivotAbs = Math.abs(m[k][k]);
      for (let i = k + 1; i < n; i++) {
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
      for (let i = k + 1; i < n; i++) {
        const f = m[i][k] / diag;
        for (let j = k; j <= n; j++) {
          m[i][j] -= f * m[k][j];
        }
      }
    }
    const x = [];
    for (let i = n - 1; i >= 0; i--) {
      if (Math.abs(m[i][i]) < PIVOT_EPS) {
        throw new Error("剛性行列が特異です");
      }
      let s = m[i][n];
      for (let j = i + 1; j < n; j++) {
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

  // Rigid footing 6-DOF: [ux, uy, uz, θx, θy, θz]
  // uz downward (compression +). θy>0 compresses +x piles. θx>0 compresses +y piles.
  // θz: ux_i = ux − θz y, uy_i = uy + θz x.
  function solveGroup(opts) {
    opts = opts || {};
    const nodes = opts.nodes || [];
    const kv = Number(opts.kv);
    const springs = opts.springs || {};
    const K1 = Number(springs.K1) || 0;
    const K2 = Number(springs.K2) || 0;
    const K4 = Number(springs.K4) || 0;
    const Hx = Number(opts.Hx) || 0;
    const Hy = Number(opts.Hy) || 0;
    const V = Number(opts.V) || 0;
    const Mx = Number(opts.Mx) || 0;
    const My = Number(opts.My) || 0;
    const Mz = Number(opts.Mz) || 0;

    const K = [];
    for (let i = 0; i < 6; i++) {
      K[i] = [0, 0, 0, 0, 0, 0];
    }

    nodes.forEach(function (node) {
      const x = Number(node.x);
      const y = Number(node.y);
      K[0][0] += K1;
      K[0][4] += K2;
      K[0][5] += -K1 * y;

      K[1][1] += K1;
      K[1][3] += K2;
      K[1][5] += K1 * x;

      K[2][2] += kv;
      K[2][3] += kv * y;
      K[2][4] += kv * x;

      K[3][1] += K2;
      K[3][2] += kv * y;
      K[3][3] += kv * y * y + K4;
      K[3][4] += kv * x * y;
      K[3][5] += K2 * x;

      K[4][0] += K2;
      K[4][2] += kv * x;
      K[4][3] += kv * x * y;
      K[4][4] += kv * x * x + K4;
      K[4][5] += -K2 * y;

      K[5][0] += -K1 * y;
      K[5][1] += K1 * x;
      K[5][3] += K2 * x;
      K[5][4] += -K2 * y;
      K[5][5] += K1 * (x * x + y * y);
    });

    const b = [Hx, Hy, V, Mx, My, Mz];
    if (Math.abs(K[5][5]) < PIVOT_EPS) {
      K[5][5] = 1;
      b[5] = 0;
    }

    const u = solveN(K, b);
    const ux = u[0];
    const uy = u[1];
    const uz = u[2];
    const tx = u[3];
    const ty = u[4];
    const tz = u[5];

    const piles = nodes.map(function (node) {
      const x = Number(node.x);
      const y = Number(node.y);
      const uxi = ux - tz * y;
      const uyi = uy + tz * x;
      const uzi = uz + ty * x + tx * y;
      const HxP = K1 * uxi + K2 * ty;
      const HyP = K1 * uyi + K2 * tx;
      const MyP = K2 * uxi + K4 * ty;
      const MxP = K2 * uyi + K4 * tx;
      return {
        id: node.id,
        x: node.x,
        y: node.y,
        P: kv * uzi,
        Hx: HxP,
        Hy: HyP,
        H: Math.hypot(HxP, HyP),
        Mx: MxP,
        My: MyP,
        M: Math.hypot(MxP, MyP),
        dv: uzi,
        dhx: uxi,
        dhy: uyi,
        dh: Math.hypot(uxi, uyi),
      };
    });

    const flags = [];
    if (opts.inclination_deg != null && Number(opts.inclination_deg) !== 0) {
      flags.push("斜杭は鉛直として処理（傾斜は未対応）");
    }

    return {
      ux: ux,
      uy: uy,
      uz: uz,
      rx: tx,
      ry: ty,
      rz: tz,
      dh: Math.hypot(ux, uy),
      piles: piles,
      flags: flags,
      dof: 6,
    };
  }

  return { solve3: solve3, solveN: solveN, solveCase: solveCase, solveGroup: solveGroup };
})();
