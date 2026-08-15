window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.safetyFactors = (function () {
  const DEFAULTS = {
    pushLong: 3,
    pushShort: 2,
    pullLong: 3,
    pullShort: 1.5,
  };

  function group(type) {
    if (type === "seismic_l2_t1" || type === "seismic_l2_t2") return "l2";
    if (type === "seismic_l1" || type === "wind") return "short";
    return "long";
  }

  function values(ov) {
    ov = ov || {};
    function pick(key) {
      const n = Number(ov[key]);
      return Number.isFinite(n) && n > 0 ? n : DEFAULTS[key];
    }
    return {
      pushLong: pick("pushLong"),
      pushShort: pick("pushShort"),
      pullLong: pick("pullLong"),
      pullShort: pick("pullShort"),
    };
  }

  function pushN(type, ov) {
    const g = group(type);
    if (g === "l2") return null;
    const v = values(ov);
    return g === "short" ? v.pushShort : v.pushLong;
  }

  function pullN(type, ov) {
    const g = group(type);
    if (g === "l2") return null;
    const v = values(ov);
    return g === "short" ? v.pullShort : v.pullLong;
  }

  return { DEFAULTS, group, values, pushN, pullN };
})();
