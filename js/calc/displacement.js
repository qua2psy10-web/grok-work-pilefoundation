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

  function zeros6() {
    const K = [];
    for (let i = 0; i < 6; i++) K[i] = [0, 0, 0, 0, 0, 0];
    return K;
  }

  function mul66(A, B) {
    const C = zeros6();
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        let s = 0;
        for (let k = 0; k < 6; k++) s += A[i][k] * B[k][j];
        C[i][j] = s;
      }
    }
    return C;
  }

  function transp6(A) {
    const T = zeros6();
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) T[i][j] = A[j][i];
    }
    return T;
  }

  function add66(A, B) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) A[i][j] += B[i][j];
    }
  }

  function mul6v(A, v) {
    const o = [];
    for (let i = 0; i < 6; i++) {
      let s = 0;
      for (let j = 0; j < 6; j++) s += A[i][j] * v[j];
      o[i] = s;
    }
    return o;
  }

  function finiteOr(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function pileLocalK(kv, K1, K2, K4) {
    // Tiny torsion about the pile axis so a single batter pile is not singular.
    const Kt = 1e-8 * (Math.abs(K1) + Math.abs(K4) + Math.abs(kv) + 1);
    return [
      [K1, 0, 0, 0, K2, 0],
      [0, K1, 0, K2, 0, 0],
      [0, 0, kv, 0, 0, 0],
      [0, K2, 0, K4, 0, 0],
      [K2, 0, 0, 0, K4, 0],
      [0, 0, 0, 0, 0, Kt],
    ];
  }

  // Local axes: n3 along pile head→tip, θ from vertical, φ azimuth of batter (0=+X).
  // θ=0, φ=0 → n1=X, n2=Y, n3=Z_down.
  function pileAxes(thetaDeg, azimDeg) {
    const th = ((Number(thetaDeg) || 0) * Math.PI) / 180;
    const ph = ((Number(azimDeg) || 0) * Math.PI) / 180;
    const st = Math.sin(th);
    const ct = Math.cos(th);
    const sp = Math.sin(ph);
    const cp = Math.cos(ph);
    return {
      n1: [ct * cp, ct * sp, -st],
      n2: [-sp, cp, 0],
      n3: [st * cp, st * sp, ct],
    };
  }

  function rotationR(ax) {
    const R = zeros6();
    for (let i = 0; i < 3; i++) {
      R[0][i] = ax.n1[i];
      R[1][i] = ax.n2[i];
      R[2][i] = ax.n3[i];
      R[3][i + 3] = ax.n1[i];
      R[4][i + 3] = ax.n2[i];
      R[5][i + 3] = ax.n3[i];
    }
    return R;
  }

  function rigidA(x, y) {
    return [
      [1, 0, 0, 0, 0, -y],
      [0, 1, 0, 0, 0, x],
      [0, 0, 1, y, x, 0],
      [0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 1],
    ];
  }

  function pileHeadParams(node, opts, springs) {
    return {
      kv: finiteOr(node.kv, Number(opts.kv) || 0),
      K1: finiteOr(node.K1, Number(springs.K1) || 0),
      K2: finiteOr(node.K2, Number(springs.K2) || 0),
      K4: finiteOr(node.K4, Number(springs.K4) || 0),
      theta: finiteOr(node.inclination_deg, Number(opts.inclination_deg) || 0),
      azim: finiteOr(node.azim_deg, Number(opts.azim_deg) || 0),
    };
  }

  // Rigid footing 6-DOF: [ux, uy, uz, θx, θy, θz]
  // uz downward (compression +). θy>0 compresses +x piles. θx>0 compresses +y piles.
  // θz: ux_i = ux − θz y, uy_i = uy + θz x.
  // Inclined piles: local Kv along axis, Chang in the two normals; T^T K T into cap DOF.
  function solveGroup(opts) {
    opts = opts || {};
    const nodes = opts.nodes || [];
    const springs = opts.springs || {};
    const Hx = Number(opts.Hx) || 0;
    const Hy = Number(opts.Hy) || 0;
    const V = Number(opts.V) || 0;
    const Mx = Number(opts.Mx) || 0;
    const My = Number(opts.My) || 0;
    const Mz = Number(opts.Mz) || 0;

    const K = zeros6();
    const prepared = nodes.map(function (node) {
      const p = pileHeadParams(node, opts, springs);
      const Kl = pileLocalK(p.kv, p.K1, p.K2, p.K4);
      const ax = pileAxes(p.theta, p.azim);
      const R = rotationR(ax);
      const A = rigidA(Number(node.x), Number(node.y));
      const Kg = mul66(transp6(R), mul66(Kl, R));
      add66(K, mul66(transp6(A), mul66(Kg, A)));
      return { node: node, p: p, Kl: Kl, R: R, A: A, ax: ax };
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

    let inclined = false;
    const piles = prepared.map(function (row) {
      const node = row.node;
      const p = row.p;
      if (Math.abs(p.theta) > 1e-9) inclined = true;
      const qi = mul6v(row.A, u);
      const qLoc = mul6v(row.R, qi);
      const FLoc = mul6v(row.Kl, qLoc);
      const FGlb = mul6v(transp6(row.R), FLoc);
      const H1 = FLoc[0];
      const H2 = FLoc[1];
      const P = FLoc[2];
      const M1 = FLoc[3];
      const M2 = FLoc[4];
      return {
        id: node.id,
        x: node.x,
        y: node.y,
        P: P,
        Fz: FGlb[2],
        Hx: FGlb[0],
        Hy: FGlb[1],
        H: Math.hypot(H1, H2),
        Mx: FGlb[3],
        My: FGlb[4],
        Mz: FGlb[5],
        M: Math.hypot(M1, M2),
        dv: qLoc[2],
        dhx: qi[0],
        dhy: qi[1],
        dh: Math.hypot(qi[0], qi[1]),
        inclination_deg: p.theta,
        azim_deg: p.azim,
        kv: p.kv,
      };
    });

    const flags = [];
    if (inclined) {
      flags.push("斜杭は杭軸方向の軸力・水平力に変換して評価");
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
