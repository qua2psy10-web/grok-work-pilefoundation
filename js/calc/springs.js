window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.springs = (function () {
  function overlap(a0, a1, b0, b1) {
    const top = Math.max(a0, b0);
    const bottom = Math.min(a1, b1);
    return { top: top, bottom: bottom, length: bottom - top };
  }

  function ensureLayers(layers) {
    const list = layers || [];
    const missing = list.some(function (layer) {
      return !Number.isFinite(layer.depthTop) || !Number.isFinite(layer.depthBottom);
    });
    if (missing && window.PileFoundation.calc.soil) {
      return window.PileFoundation.calc.soil.buildLayers(list);
    }
    return list;
  }

  function alphaAndE0FromN(opts) {
    const e0Method = opts.e0Method || "n_value";
    const khAlpha = window.PileFoundation.tables.khAlpha;
    const ov = opts.khAlphaOverrides;
    const method = khAlpha.methodRow
      ? khAlpha.methodRow(e0Method, ov)
      : khAlpha.methods[e0Method] || khAlpha.methods.n_value;
    const alpha = khAlpha.alpha(e0Method, opts.loadType, ov);
    const e0FromN = method.e0FromN != null ? method.e0FromN : 2800;
    return { alpha: alpha, e0FromN: e0FromN };
  }

  function kHfrom(alpha, E0, BH) {
    const kH0 = (1 / 0.3) * alpha * E0;
    const width = BH > 0 ? BH : 0.3;
    return kH0 * Math.pow(width / 0.3, -3 / 4);
  }

  function betaFrom(kH, D, E, I) {
    const den = 4 * E * I;
    if (!(kH > 0) || !(D > 0) || !(den > 0)) return 0;
    return Math.pow((kH * D) / den, 0.25);
  }

  function headSprings(beta, E, I, headJoint) {
    const EI = E * I;
    if (headJoint === "hinge") {
      return {
        K1: 2 * EI * Math.pow(beta, 3),
        K2: 0,
        K4: 0,
      };
    }
    return {
      K1: 4 * EI * Math.pow(beta, 3),
      K2: 2 * EI * Math.pow(beta, 2),
      K4: 2 * EI * beta,
    };
  }

  function soilStart(layers, head) {
    let top = null;
    (layers || []).forEach(function (layer) {
      if (top == null || layer.depthTop < top) top = layer.depthTop;
    });
    if (top == null || !Number.isFinite(top)) return head;
    return Math.max(head, top);
  }

  function layerKhList(layers, head, oneBeta, alpha, e0FromN, BH) {
    const from = soilStart(layers, head);
    const to = from + oneBeta;
    const rows = [];
    (layers || []).forEach(function (layer) {
      const hit = overlap(from, to, layer.depthTop, layer.depthBottom);
      const n = Number(layer.nValue);
      const E0 = e0FromN * (Number.isFinite(n) ? n : 0);
      const kH = kHfrom(alpha, E0, BH);
      rows.push({
        layerId: layer.id,
        name: layer.name,
        nValue: n,
        E0: E0,
        kH: kH,
        lengthInBeta: Math.max(0, hit.length),
      });
    });
    return rows;
  }

  function averageKh(rows) {
    let w = 0;
    let len = 0;
    (rows || []).forEach(function (row) {
      if (row.lengthInBeta > 0 && Number.isFinite(row.kH)) {
        w += row.kH * row.lengthInBeta;
        len += row.lengthInBeta;
      }
    });
    return len > 0 ? w / len : 0;
  }

  function iterate(opts, khFn) {
    const D = Number(opts.D);
    const E = Number(opts.E);
    const I = Number(opts.I);
    let BH = D;
    let kH = khFn(BH);
    let beta = betaFrom(kH, D, E, I);
    for (let i = 0; i < 12; i++) {
      if (!(beta > 0)) break;
      const nextBH = Math.sqrt(D / beta);
      const nextKh = khFn(nextBH);
      const nextBeta = betaFrom(nextKh, D, E, I);
      BH = nextBH;
      kH = nextKh;
      if (Math.abs(nextBeta - beta) < 1e-8) {
        beta = nextBeta;
        break;
      }
      beta = nextBeta;
    }
    return { kH: kH, beta: beta, BH: BH };
  }

  function pack(opts, core, extra) {
    const E = Number(opts.E);
    const I = Number(opts.I);
    const headJoint = opts.headJoint || "rigid";
    const K = headSprings(core.beta, E, I, headJoint);
    return Object.assign(
      {
        kH: core.kH,
        beta: core.beta,
        BH: core.BH,
        oneBeta: core.beta > 0 ? 1 / core.beta : 0,
        K1: K.K1,
        K2: K.K2,
        K3: K.K2,
        K4: K.K4,
        headJoint: headJoint,
      },
      extra || {}
    );
  }

  function fromN(opts, nValue) {
    const ae = alphaAndE0FromN(opts);
    let E0;
    if (opts.E0 != null && Number.isFinite(Number(opts.E0))) {
      E0 = Number(opts.E0);
    } else {
      E0 = ae.e0FromN * nValue;
    }
    const kH0 = (1 / 0.3) * ae.alpha * E0;
    const core = iterate(opts, function (BH) {
      return kHfrom(ae.alpha, E0, BH);
    });
    return pack(opts, core, {
      E0: E0,
      alpha: ae.alpha,
      kH0: kH0,
      layers: [],
    });
  }

  function fromLayers(opts) {
    const layers = ensureLayers(opts.layers);
    const head = opts.head != null ? Number(opts.head) : 0;
    const ae = alphaAndE0FromN(opts);
    const core = iterate(opts, function (BH) {
      const betaGuess = BH > 0 && Number(opts.D) > 0 ? Number(opts.D) / (BH * BH) : 0;
      const oneBeta = betaGuess > 0 ? 1 / betaGuess : Number(opts.D) || 1;
      const rows = layerKhList(layers, head, oneBeta, ae.alpha, ae.e0FromN, BH);
      const avg = averageKh(rows);
      if (avg > 0) return avg;
      const firstSoil = layers[0];
      const n0 = firstSoil ? Number(firstSoil.nValue) : 0;
      return kHfrom(ae.alpha, ae.e0FromN * (n0 > 0 ? n0 : 1), BH);
    });
    const rows = layerKhList(layers, head, core.beta > 0 ? 1 / core.beta : 0, ae.alpha, ae.e0FromN, core.BH);
    let E0eq = 0;
    if (ae.alpha > 0) {
      E0eq = (core.kH / kHfrom(ae.alpha, 1, core.BH)) || 0;
    }
    return pack(opts, core, {
      E0: E0eq,
      alpha: ae.alpha,
      kH0: (1 / 0.3) * ae.alpha * E0eq,
      layers: rows,
    });
  }

  function calculate(opts) {
    opts = opts || {};
    if (opts.layers && opts.layers.length && !(opts.nValue != null && Number.isFinite(Number(opts.nValue)))) {
      return fromLayers(opts);
    }
    const nValue = Number(opts.nValue);
    return fromN(opts, Number.isFinite(nValue) ? nValue : 0);
  }

  return { calculate: calculate, kHfrom: kHfrom };
})();
