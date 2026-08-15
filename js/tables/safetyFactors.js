window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.safetyFactors = (function () {
  function group(type) {
    if (type === "seismic_l2_t1" || type === "seismic_l2_t2") return "l2";
    if (type === "seismic_l1" || type === "wind") return "short";
    return "long";
  }

  function pushN(type) {
    const g = group(type);
    if (g === "l2") return null;
    return g === "short" ? 2 : 3;
  }

  function pullN(type) {
    const g = group(type);
    if (g === "l2") return null;
    return g === "short" ? 1.5 : 3;
  }

  return { group, pushN, pullN };
})();
