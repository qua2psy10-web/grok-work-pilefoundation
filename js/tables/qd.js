window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.qd = (function () {
  const DEFAULTS = {
    cip: {
      sand: { mul: 100, cap: 3000 },
      gravel: { add: 3000, mul: 50, cap: 5000 },
      clay: { mul: 30, cap: 1500 },
      rock: { qd: 5000 },
    },
    driven: { mul: 300, nCap: 100, qdCap: 15000 },
    milk: {
      sand: { mul: 150, cap: 7500 },
      gravel: { mul: 200, cap: 10000 },
    },
    rotary: {
      "1.5": {
        sand: { mul: 120, cap: 6000 },
        gravel: { mul: 130, cap: 6500 },
      },
      "2": {
        sand: { mul: 100, cap: 5000 },
        gravel: { mul: 115, cap: 5750 },
      },
    },
  };

  function merge(base, ov) {
    if (!ov || typeof ov !== "object") return base;
    const out = {};
    Object.keys(base).forEach(function (k) {
      const bv = base[k];
      const ovv = ov[k];
      if (ovv != null && typeof ovv === "object" && !Array.isArray(ovv) && typeof bv === "object" && bv !== null && typeof ovv !== "function") {
        out[k] = merge(bv, ovv);
      } else {
        out[k] = ovv != null ? ovv : bv;
      }
    });
    Object.keys(ov).forEach(function (k) {
      if (!(k in out)) out[k] = ov[k];
    });
    return out;
  }

  function pack(qd, note, applicable, areaKind) {
    return { qd: qd, note: note, applicable: applicable, areaKind: areaKind };
  }

  function minCap(raw, cap) {
    return Math.min(cap, raw);
  }

  function lookupCip(soilType, n, cip) {
    if (soilType === "gravel") {
      const c = cip.gravel;
      return pack(minCap(c.add + c.mul * n, c.cap), "3000+50N（上限 " + c.cap + "）", true, "pile");
    }
    if (soilType === "clay") {
      const c = cip.clay;
      return pack(minCap(c.mul * n, c.cap), "30N（上限 " + c.cap + "）", true, "pile");
    }
    if (soilType === "rock") {
      return pack(cip.rock.qd, "岩 5000（参考）", true, "pile");
    }
    const c = cip.sand;
    return pack(minCap(c.mul * n, c.cap), "100N（上限 " + c.cap + "）", true, "pile");
  }

  function lookupDriven(n, driven) {
    const nUse = Math.min(n, driven.nCap);
    const qd = minCap(driven.mul * nUse, driven.qdCap);
    return pack(qd, "300N（N≤" + driven.nCap + "、qd≤" + driven.qdCap + "）", true, "pile");
  }

  function lookupMilk(soilType, n, milk, areaKind) {
    const applicable = soilType === "sand" || soilType === "gravel";
    const c = soilType === "gravel" ? milk.gravel : milk.sand;
    const qd = minCap(c.mul * n, c.cap);
    const note = applicable
      ? c.mul + "N（上限 " + c.cap + "）"
      : "H24 表の適用外、要別途検討";
    return pack(qd, note, applicable, areaKind);
  }

  function lookupRotary(soilType, n, ratio, rotary) {
    const key = Number(ratio) === 2 ? "2" : "1.5";
    const row = rotary[key] || rotary["1.5"];
    const applicable = soilType === "sand" || soilType === "gravel";
    const c = soilType === "gravel" ? row.gravel : row.sand;
    const qd = minCap(c.mul * n, c.cap);
    const note = applicable
      ? c.mul + "N（上限 " + c.cap + "）"
      : "H24 表の適用外、要別途検討";
    return pack(qd, note, applicable, "blade");
  }

  function lookup(args) {
    args = args || {};
    const method = args.method;
    const soilType = String(args.soilType || "sand").toLowerCase();
    const nValue = Number(args.nValue);
    const ov = args.overrides || {};
    const cfg = merge(DEFAULTS, ov);

    if (typeof ov.lookup === "function") return ov.lookup(args);
    if (typeof ov.qd === "function") {
      const qd = ov.qd(args);
      return pack(qd, ov.note || "上書き", ov.applicable !== false, ov.areaKind || "pile");
    }
    if (Number.isFinite(ov.qd)) {
      return pack(ov.qd, ov.note || "上書き", ov.applicable !== false, ov.areaKind || "pile");
    }

    if (method === "cast_in_place") return lookupCip(soilType, nValue, cfg.cip);
    if (method === "driven_hammer" || method === "driven_vibro") return lookupDriven(nValue, cfg.driven);
    if (method === "inner_excavation" && args.innerExcavationTip === "final_blow") {
      return lookupDriven(nValue, cfg.driven);
    }
    if (method === "inner_excavation" || method === "pre_boring") {
      return lookupMilk(soilType, nValue, cfg.milk, "pile");
    }
    if (method === "soil_cement") {
      return lookupMilk(soilType, nValue, cfg.milk, "soil_cement_column");
    }
    if (method === "rotary") {
      return lookupRotary(soilType, nValue, args.rotaryBladeRatio, cfg.rotary);
    }

    return pack(0, "未知の工法", false, "pile");
  }

  return { lookup, DEFAULTS };
})();
