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

  function table() {
    return window.PileFoundation.tables.spacing || {};
  }

  function layerAtTip(layers, tipDepth) {
    let hit = null;
    (layers || []).forEach(function (layer) {
      if (tipDepth >= layer.depthTop && tipDepth <= layer.depthBottom) {
        hit = layer;
      }
    });
    if (hit) return hit;
    const list = layers || [];
    return list.length ? list[list.length - 1] : null;
  }

  function embedment(opts) {
    opts = opts || {};
    const D = Number(opts.diameter_m);
    const head = Number(opts.headDepth_m);
    const length = Number(opts.length_m);
    const deg = Number(opts.inclination_deg) || 0;
    const th = (deg * Math.PI) / 180;
    let c = Math.cos(th);
    if (!(c > 1e-6)) c = 1e-6;
    const tip = head + length * c;
    const requiredRatio = Number.isFinite(table().embedmentRatio) ? table().embedmentRatio : 1;
    const required = requiredRatio * D;
    const layer = layerAtTip(opts.layers, tip);
    const into = layer ? tip - layer.depthTop : 0;
    return {
      ok: Number.isFinite(into) && Number.isFinite(required) && into + 1e-12 >= required,
      into_m: into,
      required_m: required,
      requiredRatio: requiredRatio,
      layerId: layer && layer.id,
      layerName: layer && (layer.name || layer.id),
      tipDepth_m: tip,
    };
  }

  function edge(opts) {
    opts = opts || {};
    const D = Number(opts.diameter_m);
    const footing = opts.footing || {};
    const Lx = Number(footing.Lx_m);
    const Ly = Number(footing.Ly_m);
    const requiredRatio = Number.isFinite(table().edgeRatio) ? table().edgeRatio : 1;
    const required = requiredRatio * D;
    if (!(Lx > 0) || !(Ly > 0)) {
      return { ok: true, skipped: true, minClear_m: null, required_m: required, requiredRatio: requiredRatio };
    }
    const hx = Lx / 2;
    const hy = Ly / 2;
    let minClear = Infinity;
    (opts.nodes || []).forEach(function (n) {
      const cx = hx - Math.abs(Number(n.x));
      const cy = hy - Math.abs(Number(n.y));
      const clear = Math.min(cx, cy);
      if (clear < minClear) minClear = clear;
    });
    if (!Number.isFinite(minClear)) {
      return { ok: true, skipped: true, minClear_m: null, required_m: required, requiredRatio: requiredRatio };
    }
    return {
      ok: minClear + 1e-12 >= required,
      skipped: false,
      minClear_m: minClear,
      required_m: required,
      requiredRatio: requiredRatio,
    };
  }

  function layout(opts) {
    opts = opts || {};
    const ed = edge(opts);
    const piles = opts.piles;
    if (Array.isArray(piles) && piles.length) {
      const rows = piles.map(function (p) {
        return embedment({
          layers: opts.layers,
          headDepth_m: opts.headDepth_m,
          length_m: p.length_m,
          diameter_m: p.diameter_m,
          inclination_deg: p.inclination_deg,
        });
      });
      let worst = rows[0];
      rows.forEach(function (row) {
        if (row.into_m < worst.into_m) worst = row;
      });
      const embOk = rows.every(function (row) {
        return row.ok;
      });
      return {
        embedment: Object.assign({}, worst, { ok: embOk }),
        edge: ed,
        ok: embOk && ed.ok,
        pileEmbedment: rows,
      };
    }
    const emb = embedment(opts);
    return {
      embedment: emb,
      edge: ed,
      ok: emb.ok && ed.ok,
    };
  }

  return { check: check, embedment: embedment, edge: edge, layout: layout };
})();
