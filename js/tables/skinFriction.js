window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.skinFriction = (function () {
  const DEFAULTS = {
    cip: {
      sandMul: 5,
      sandCap: 200,
      clayMul: 10,
      clayCap: 150,
      clayNMin: 5,
    },
    driven: {
      sandMul: 2,
      sandCap: 200,
      clayMul: 10,
      clayCap: 150,
    },
    inner: {
      sandMul: 2,
      sandCap: 150,
      clayMul: 10,
      clayCap: 150,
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

  function pack(fiVal, capped, skip, note) {
    return { fi: fiVal, capped: capped, skip: skip, note: note };
  }

  function clayFi(n, cohesion, mul, cap) {
    if (Number.isFinite(cohesion)) {
      const fiVal = Math.min(cohesion, cap);
      return pack(fiVal, cohesion >= cap, false, cohesion >= cap ? "上限適用" : "c");
    }
    const raw = mul * n;
    const fiVal = Math.min(raw, cap);
    return pack(fiVal, raw >= cap, false, raw >= cap ? "上限適用" : mul + "N");
  }

  function sandFi(n, mul, cap) {
    const raw = mul * n;
    const fiVal = Math.min(raw, cap);
    return pack(fiVal, raw >= cap, false, raw >= cap ? "上限適用" : mul + "N");
  }

  function fiCip(soilType, n, cohesion, c) {
    if (soilType === "clay") {
      if (n < c.clayNMin && !Number.isFinite(cohesion)) {
        return pack(0, false, true, "N<5 のため N 式不使用");
      }
      return clayFi(n, cohesion, c.clayMul, c.clayCap);
    }
    return sandFi(n, c.sandMul, c.sandCap);
  }

  function fiSandClay(soilType, n, cohesion, c) {
    if (soilType === "clay") return clayFi(n, cohesion, c.clayMul, c.clayCap);
    return sandFi(n, c.sandMul, c.sandCap);
  }

  function fi(args) {
    args = args || {};
    const method = args.method;
    const soilType = String(args.soilType || "sand").toLowerCase();
    const nValue = Number(args.nValue);
    const cohesion = args.cohesion;
    const ov = args.overrides || {};
    const cfg = merge(DEFAULTS, ov);

    if (typeof ov.fi === "function") return ov.fi(args);
    if (Number.isFinite(ov.fi)) {
      return pack(ov.fi, Boolean(ov.capped), Boolean(ov.skip), ov.note || "上書き");
    }

    if (method === "cast_in_place" || method === "soil_cement") {
      return fiCip(soilType, nValue, cohesion, cfg.cip);
    }
    if (method === "driven_hammer" || method === "driven_vibro" || method === "rotary") {
      return fiSandClay(soilType, nValue, cohesion, cfg.driven);
    }
    if (method === "inner_excavation" || method === "pre_boring") {
      return fiSandClay(soilType, nValue, cohesion, cfg.inner);
    }

    return fiSandClay(soilType, nValue, cohesion, cfg.driven);
  }

  return { fi, DEFAULTS };
})();
