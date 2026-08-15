window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.springs = (function () {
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

  function nAtHead(layers, head) {
    const soil = window.PileFoundation.calc.soil;
    if (soil && soil.weightedN) {
      const n = soil.weightedN(layers, head, head + 1e-6);
      if (n > 0) return n;
    }
    let found = null;
    (layers || []).forEach(function (layer) {
      if (head >= layer.depthTop && head < layer.depthBottom) {
        found = Number(layer.nValue);
      }
    });
    if (found == null && layers && layers.length) {
      found = Number(layers[0].nValue);
    }
    return found == null || !Number.isFinite(found) ? 0 : found;
  }

  function fromN(opts, nValue) {
    const D = Number(opts.D);
    const E = Number(opts.E);
    const I = Number(opts.I);
    const e0Method = opts.e0Method || "n_value";
    const headJoint = opts.headJoint || "rigid";
    const khAlpha = window.PileFoundation.tables.khAlpha;
    const ov = opts.khAlphaOverrides;
    const method = khAlpha.methodRow ? khAlpha.methodRow(e0Method, ov) : (khAlpha.methods[e0Method] || khAlpha.methods.n_value);
    const alpha = khAlpha.alpha(e0Method, opts.loadType, ov);

    let E0;
    if (opts.E0 != null && Number.isFinite(Number(opts.E0))) {
      E0 = Number(opts.E0);
    } else {
      const e0FromN = method.e0FromN != null ? method.e0FromN : 2800;
      E0 = e0FromN * nValue;
    }

    const kH0 = (1 / 0.3) * alpha * E0;
    const kH = kH0 * Math.pow(D / 0.3, -3 / 4);
    const beta = Math.pow((kH * D) / (4 * E * I), 1 / 4);
    const EI = E * I;

    let K1;
    let K2;
    let K4;
    if (headJoint === "hinge") {
      K1 = 2 * EI * Math.pow(beta, 3);
      K2 = 0;
      K4 = 0;
    } else {
      K1 = 4 * EI * Math.pow(beta, 3);
      K2 = 2 * EI * Math.pow(beta, 2);
      K4 = 2 * EI * beta;
    }

    return {
      E0: E0,
      alpha: alpha,
      kH0: kH0,
      kH: kH,
      beta: beta,
      K1: K1,
      K2: K2,
      K3: K2,
      K4: K4,
      headJoint: headJoint,
    };
  }

  function calculate(opts) {
    opts = opts || {};
    if (opts.nValue != null && Number.isFinite(Number(opts.nValue))) {
      return fromN(opts, Number(opts.nValue));
    }

    const soil = window.PileFoundation.calc.soil;
    const layers = ensureLayers(opts.layers);
    const head = opts.head != null ? Number(opts.head) : 0;
    let nValue = nAtHead(layers, head);
    const first = fromN(opts, nValue);

    if (!soil || !soil.weightedN || !(first.beta > 0)) {
      return first;
    }

    const n2 = soil.weightedN(layers, head, head + 1 / first.beta);
    if (!Number.isFinite(n2) || n2 === nValue) {
      return first;
    }
    return fromN(opts, n2);
  }

  return { calculate: calculate };
})();
