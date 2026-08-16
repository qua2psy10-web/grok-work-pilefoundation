window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.liquefaction = (function () {
  const GAMMA_W = 10;

  function skipped(layer, note) {
    return {
      layerId: layer.id,
      status: "skipped",
      R: null,
      L: null,
      FL: null,
      de: 1,
      note: note,
    };
  }

  function missingNum(x) {
    return x == null || !Number.isFinite(Number(x));
  }

  function soilTypeOk(t) {
    const s = String(t || "").toLowerCase();
    return s === "sand" || s === "gravel";
  }

  function ensureLayers(layers) {
    const list = layers || [];
    const missing = list.some(function (l) {
      return !Number.isFinite(l.depthTop) || !Number.isFinite(l.depthBottom);
    });
    if (missing) {
      return window.PileFoundation.calc.soil.buildLayers(list);
    }
    return list;
  }

  function sigmaVAt(layers, mid, gwl) {
    let sigma = 0;
    layers.forEach(function (layer) {
      const from = layer.depthTop;
      const to = Math.min(layer.depthBottom, mid);
      if (to <= from) return;

      const dryTo = Math.min(to, gwl);
      if (dryTo > from) {
        sigma += Number(layer.gamma_kNm3) * (dryTo - from);
      }
      const satFrom = Math.max(from, gwl);
      if (to > satFrom) {
        sigma += Number(layer.gammaSat_kNm3) * (to - satFrom);
      }
    });
    return sigma;
  }

  function evaluate(opts) {
    opts = opts || {};
    const gwl = Number(opts.gwl_m);
    const kh = Number(opts.kh);
    const layers = ensureLayers(opts.layers);
    const deFromFL = window.PileFoundation.tables.liquefaction.deFromFL;
    const overrides = opts.overrides || {};

    return layers.map(function (layer) {
      if (Number.isFinite(layer.depthBottom) && Number.isFinite(gwl) && layer.depthBottom <= gwl) {
        return skipped(layer, "地下水位以浅");
      }
      if (!layer.liquefiable) {
        return skipped(layer, "液状化対象外");
      }
      if (!soilTypeOk(layer.soilType)) {
        return skipped(layer, "砂・礫以外");
      }
      if (missingNum(layer.fc_pct) || missingNum(layer.d50_mm)) {
        return skipped(layer, "Fc または D50 不足");
      }

      const mid = (layer.depthTop + layer.depthBottom) / 2;
      const sigmaV = sigmaVAt(layers, mid, gwl);
      const sigmaVp = sigmaV - GAMMA_W * Math.max(0, mid - gwl);

      if (!Number.isFinite(kh) || kh === 0 || !Number.isFinite(sigmaVp) || sigmaVp === 0) {
        return skipped(layer, "kh=0 または有効上載圧=0");
      }

      const T = window.PileFoundation.tables.liquefaction;
      const rd = T.rd(mid);
      const Lval = rd * kh * sigmaV / sigmaVp;
      if (!Number.isFinite(Lval) || Lval === 0) {
        return skipped(layer, "L=0");
      }

      const corr = T.correctN({
        nValue: layer.nValue,
        sigmaVp: sigmaVp,
        fc_pct: layer.fc_pct,
        d50_mm: layer.d50_mm,
      });
      if (corr.Na == null || !Number.isFinite(corr.Na)) {
        return skipped(layer, "Na が算定できない");
      }

      const RL = T.RL(corr.Na);
      const cw = T.cw(RL, opts.loadType);
      const R = cw * RL;
      const FL = R / Lval;
      if (!Number.isFinite(FL)) {
        return skipped(layer, "FL が非有限");
      }
      const de = deFromFL(FL, overrides);
      const notes = [];
      if (corr.kind === "d50") notes.push("Na は D50 補正（礫）");
      else notes.push("Na は Fc 補正");
      if (Number(layer.d50_mm) > 10) notes.push("D50>10mm は判定対象外の可能性");

      return {
        layerId: layer.id,
        status: "ok",
        R: R,
        RL: RL,
        cw: cw,
        rd: rd,
        L: Lval,
        FL: FL,
        de: de,
        N1: corr.N1,
        Na: corr.Na,
        naKind: corr.kind,
        note: notes.join("、"),
      };
    });
  }

  return { evaluate };
})();
