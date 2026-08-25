window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.trial = (function () {
  const CIP_D = [0.8, 1.0, 1.2, 1.5, 1.8, 2.0, 2.5];
  const STEEL_D = [0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.5];
  const STEEL = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };
  const GRIDS = [
    [2, 2],
    [2, 3],
    [3, 2],
    [3, 3],
    [3, 4],
    [4, 3],
    [4, 4],
    [5, 5],
  ];

  function uniqueSorted(values) {
    const seen = {};
    const out = [];
    values.forEach(function (v) {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return;
      const key = n.toFixed(3);
      if (seen[key]) return;
      seen[key] = true;
      out.push(n);
    });
    out.sort(function (a, b) {
      return a - b;
    });
    return out;
  }

  function diametersFor(spec) {
    const d0 = Number(spec && spec.diameter_m);
    const base = STEEL[spec && spec.pileType] ? STEEL_D : CIP_D;
    return uniqueSorted(base.concat(Number.isFinite(d0) ? [d0] : []));
  }

  function gridsFor(arr) {
    const rows = Number(arr && arr.rows);
    const cols = Number(arr && arr.cols);
    const list = GRIDS.slice();
    if (rows >= 2 && cols >= 2) list.push([rows, cols]);
    const seen = {};
    return list.filter(function (g) {
      const key = g[0] + "x" + g[1];
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  function permanentCase(result) {
    const cases = (result && result.cases) || [];
    for (let i = 0; i < cases.length; i++) {
      if (cases[i].loadCase && cases[i].loadCase.type === "permanent") return cases[i];
    }
    return cases[0] || null;
  }

  function pileCountOf(project) {
    const arr = (project && project.arrangement) || {};
    const nodes = window.PileFoundation.calc.arrangement.nodes(
      arr.rows,
      arr.cols,
      arr.spacingX_m,
      arr.spacingY_m,
      arr.omittedIds
    );
    return nodes.length;
  }

  function metrics(result) {
    const perm = permanentCase(result);
    const b = (perm && perm.bearing) || {};
    const piles = (perm && perm.piles) || [];
    const pn = b.nsfApplied ? Number(b.pn) || 0 : 0;
    let maxP = null;
    let maxPpn = null;
    let pushOk = null;
    piles.forEach(function (p) {
      const P = Number(p.P);
      if (!Number.isFinite(P)) return;
      if (maxP == null || P > maxP) maxP = P;
      const bp = p.bearing || b;
      const pnP = bp.nsfApplied ? Number(bp.pn) || 0 : 0;
      const ppn = P >= 0 ? P + pnP : P;
      if (maxPpn == null || ppn > maxPpn) maxPpn = ppn;
      const raP = bp.raApplicable ? bp.ra : b.raApplicable ? b.ra : null;
      if (raP != null) {
        const okP = ppn <= raP + 1e-9;
        pushOk = pushOk == null ? okP : pushOk && okP;
      }
    });
    const ra = b.raApplicable ? b.ra : null;
    const layout = (result && result.layout) || {};
    const spacing = result && result.spacing ? result.spacing.ok : null;
    return {
      ra: ra,
      maxP: maxP,
      maxPpn: maxPpn,
      pn: pn,
      pushOk: pushOk,
      spacingOk: spacing,
      embedmentOk: layout.embedment ? layout.embedment.ok : null,
      edgeOk: layout.edge && !layout.edge.skipped ? layout.edge.ok : null,
      error: null,
    };
  }

  function clone(project, specPatch, arrPatch) {
    return {
      version: project.version || 1,
      meta: project.meta,
      ground: project.ground,
      pileSpec: Object.assign({}, project.pileSpec, specPatch || {}),
      footing: project.footing,
      arrangement: Object.assign({}, project.arrangement, arrPatch || {}),
      loadCases: project.loadCases,
      tableOverrides: project.tableOverrides,
    };
  }

  function runOne(project, specPatch, arrPatch, label) {
    const next = clone(project, specPatch, arrPatch);
    const spec = next.pileSpec;
    const arr = next.arrangement;
    const row = {
      label: label,
      diameter_m: Number(spec.diameter_m),
      rows: Number(arr.rows),
      cols: Number(arr.cols),
      pileCount: pileCountOf(next),
      length_m: Number(spec.length_m),
      ra: null,
      maxP: null,
      maxPpn: null,
      pn: 0,
      pushOk: null,
      spacingOk: null,
      embedmentOk: null,
      edgeOk: null,
      costYen: null,
      error: null,
    };
    try {
      const result = window.PileFoundation.calc.design.run(next);
      const m = metrics(result);
      Object.keys(m).forEach(function (k) {
        row[k] = m[k];
      });
      const costFn = window.PileFoundation.tables.materials.unitCostYenPerM || {};
      const over = ((project.tableOverrides || {}).unitCostYenPerM) || {};
      const yen = over[spec.pileType] != null ? over[spec.pileType] : costFn[spec.pileType];
      if (Number.isFinite(Number(yen)) && Number.isFinite(row.length_m)) {
        row.costYen = Number(yen) * row.length_m * row.pileCount;
      }
    } catch (e) {
      row.error = e.message || String(e);
    }
    return row;
  }

  function pickRecommended(rows) {
    const ok = rows.filter(function (r) {
      return r.pushOk === true && !r.error;
    });
    if (!ok.length) return null;
    ok.sort(function (a, b) {
      if (a.pileCount !== b.pileCount) return a.pileCount - b.pileCount;
      return a.diameter_m - b.diameter_m;
    });
    return ok[0];
  }

  function diameters(project) {
    const ds = diametersFor(project.pileSpec);
    const rows = ds.map(function (d) {
      return runOne(project, { diameter_m: d }, null, "D=" + d + " m");
    });
    return {
      kind: "diameter",
      rows: rows,
      recommended: pickRecommended(rows),
      note: "杭長・配置・間隔は固定。常時の最大 P+Pn ≤ Ra を判定。",
    };
  }

  function counts(project) {
    const grids = gridsFor(project.arrangement);
    const rows = grids.map(function (g) {
      return runOne(
        project,
        null,
        { rows: g[0], cols: g[1], omittedIds: [] },
        g[0] + "×" + g[1]
      );
    });
    rows.sort(function (a, b) {
      if (a.pileCount !== b.pileCount) return a.pileCount - b.pileCount;
      return a.rows - b.rows;
    });
    return {
      kind: "count",
      rows: rows,
      recommended: pickRecommended(rows),
      note: "杭径・間隔は固定。中抜きは外して格子だけ変える。常時の最大 P+Pn ≤ Ra を判定。",
    };
  }

  return {
    diametersFor: diametersFor,
    gridsFor: gridsFor,
    metrics: metrics,
    diameters: diameters,
    counts: counts,
  };
})();
