window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.soil = (function () {
  function overlap(a0, a1, b0, b1) {
    const top = Math.max(a0, b0);
    const bottom = Math.min(a1, b1);
    return { top: top, bottom: bottom, length: bottom - top };
  }

  function buildLayers(layers) {
    let depthTop = 0;
    return (layers || []).map(function (layer) {
      const thickness = Number(layer.thickness_m);
      const depthBottom = depthTop + thickness;
      const out = Object.assign({}, layer, {
        depthTop: depthTop,
        depthBottom: depthBottom,
      });
      depthTop = depthBottom;
      return out;
    });
  }

  function weightedN(layers, from, to) {
    const list = layers || [];
    const needBuild = list.some(function (layer) {
      return !Number.isFinite(layer.depthTop) || !Number.isFinite(layer.depthBottom);
    });
    const built = needBuild ? buildLayers(list) : list;
    let weighted = 0;
    let totalLen = 0;
    built.forEach(function (layer) {
      const hit = overlap(from, to, layer.depthTop, layer.depthBottom);
      if (hit.length > 0) {
        weighted += Number(layer.nValue) * hit.length;
        totalLen += hit.length;
      }
    });
    return totalLen > 0 ? weighted / totalLen : 0;
  }

  function tipAverageN(layers, tipDepth, D) {
    const from = tipDepth - D;
    const to = tipDepth + D;
    let weighted = 0;
    let totalLen = 0;
    let belowLen = 0;
    (layers || []).forEach(function (layer) {
      const hit = overlap(from, to, layer.depthTop, layer.depthBottom);
      if (hit.length > 0) {
        weighted += Number(layer.nValue) * hit.length;
        totalLen += hit.length;
      }
      const below = overlap(tipDepth, to, layer.depthTop, layer.depthBottom);
      if (below.length > 0) belowLen += below.length;
    });
    return {
      nValue: totalLen > 0 ? weighted / totalLen : 0,
      truncated: belowLen + 1e-12 < D,
      from: from,
      to: to,
    };
  }

  function cosInclination(deg) {
    const th = ((Number(deg) || 0) * Math.PI) / 180;
    const c = Math.cos(th);
    return c > 1e-6 ? c : 1e-6;
  }

  function nsfSegments(layers, headDepth, length, D, inclination_deg) {
    let neutral = null;
    let neutralId = null;
    (layers || []).forEach(function (layer) {
      if (layer.consolidating) {
        neutral = layer.depthBottom;
        neutralId = layer.id;
      }
    });
    if (neutral == null) {
      return { applied: false, neutral_m: null, neutralId: null, segments: [] };
    }
    const c = cosInclination(inclination_deg);
    const skinTop = headDepth;
    const skinBottom = headDepth + (length - D) * c;
    const nsfBottom = Math.min(skinBottom, neutral);
    const segs = [];
    if (nsfBottom > skinTop) {
      (layers || []).forEach(function (layer) {
        const hit = overlap(skinTop, nsfBottom, layer.depthTop, layer.depthBottom);
        if (hit.length > 0) {
          segs.push({
            layerId: layer.id,
            soilType: layer.soilType,
            nValue: layer.nValue,
            cohesion_kNm2: layer.cohesion_kNm2,
            length_m: hit.length / c,
            overlapTop: hit.top,
            overlapBottom: hit.bottom,
          });
        }
      });
    }
    return {
      applied: segs.length > 0,
      neutral_m: neutral,
      neutralId: neutralId,
      segments: segs,
    };
  }

  function skinSegments(layers, headDepth, length, D, inclination_deg) {
    const c = cosInclination(inclination_deg);
    const skinTop = headDepth;
    const skinBottom = headDepth + (length - D) * c;
    const segs = [];
    (layers || []).forEach(function (layer) {
      const hit = overlap(skinTop, skinBottom, layer.depthTop, layer.depthBottom);
      if (hit.length > 0) {
        segs.push({
          layerId: layer.id,
          soilType: layer.soilType,
          nValue: layer.nValue,
          cohesion_kNm2: layer.cohesion_kNm2,
          length_m: hit.length / c,
          overlapTop: hit.top,
          overlapBottom: hit.bottom,
        });
      }
    });
    return segs;
  }

  function effectivePileWeight(opts) {
    const area = opts.area_m2;
    const length = opts.length_m;
    const head = opts.headDepth_m;
    const c = cosInclination(opts.inclination_deg);
    const tip = head + length * c;
    const gwl = opts.gwl_m;
    const gamma = opts.gamma_kNm3;
    const gammaW = opts.gammaW;
    const above = overlap(head, tip, -Infinity, gwl);
    const sub = overlap(head, tip, gwl, Infinity);
    const LAbove = Math.max(0, above.length) / c;
    const LSub = Math.max(0, sub.length) / c;
    return gamma * area * LAbove + (gamma - gammaW) * area * LSub;
  }

  function steelArea(D_m, t_mm, corrosion_mm) {
    const tEff_m = Math.max(Number(t_mm) - Number(corrosion_mm), 0) / 1000;
    const inner = D_m - 2 * tEff_m;
    if (inner <= 0) return (Math.PI / 4) * D_m * D_m;
    return (Math.PI / 4) * (D_m * D_m - inner * inner);
  }

  function tipArea(opts) {
    const D = opts.diameter_m;
    if (opts.pileType === "rotary_steel" || opts.method === "rotary") {
      const blade = (opts.rotaryBladeRatio || 0) * D;
      return (Math.PI / 4) * blade * blade;
    }
    if (opts.pileType === "steel_soil_cement" || opts.method === "soil_cement") {
      const col = opts.soilCementDiameter_m == null ? D : opts.soilCementDiameter_m;
      return (Math.PI / 4) * col * col;
    }
    return (Math.PI / 4) * D * D;
  }

  return {
    buildLayers: buildLayers,
    weightedN: weightedN,
    tipAverageN: tipAverageN,
    cosInclination: cosInclination,
    nsfSegments: nsfSegments,
    skinSegments: skinSegments,
    effectivePileWeight: effectivePileWeight,
    steelArea: steelArea,
    tipArea: tipArea,
  };
})();
