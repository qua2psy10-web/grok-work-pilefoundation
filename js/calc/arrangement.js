window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.arrangement = (function () {
  // Origin at grid center. Row index increases with +Y, col with +X.
  function nodes(rows, cols, spacingX, spacingY, omittedIds) {
    const omit = {};
    (omittedIds || []).forEach(function (id) {
      omit[id] = true;
    });
    const x0 = (cols - 1) / 2;
    const y0 = (rows - 1) / 2;
    const out = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const id = "r" + row + "c" + col;
        if (omit[id]) continue;
        out.push({
          id: id,
          row: row,
          col: col,
          x: (col - x0) * spacingX,
          y: (row - y0) * spacingY,
        });
      }
    }
    return out;
  }

  function cosInclination(deg) {
    const th = ((Number(deg) || 0) * Math.PI) / 180;
    const c = Math.cos(th);
    return c > 1e-6 ? c : 1e-6;
  }

  function overrideOf(arr, id) {
    const map = arr && arr.specOverrides;
    const ov = map && map[id];
    return ov && typeof ov === "object" ? ov : {};
  }

  function azimOf(node, arr, ov) {
    if (ov.azim_deg != null && Number.isFinite(Number(ov.azim_deg))) return Number(ov.azim_deg);
    const dir = (arr && arr.inclination_dir) || "x";
    const x = Number(node.x) || 0;
    const y = Number(node.y) || 0;
    if (dir === "-x") return 180;
    if (dir === "y") return 90;
    if (dir === "-y") return 270;
    if (dir === "outward-x") return x < 0 ? 180 : 0;
    if (dir === "outward-y") return y < 0 ? 270 : 90;
    return 0;
  }

  function thetaOf(node, arr, ov) {
    if (ov.inclination_deg != null && Number.isFinite(Number(ov.inclination_deg))) {
      return Number(ov.inclination_deg);
    }
    const deg = Number(arr && arr.inclination_deg) || 0;
    const dir = (arr && arr.inclination_dir) || "x";
    if (dir === "outward-x" && Math.abs(Number(node.x) || 0) < 1e-9) return 0;
    if (dir === "outward-y" && Math.abs(Number(node.y) || 0) < 1e-9) return 0;
    return deg;
  }

  function instance(node, spec, arr) {
    node = node || {};
    spec = spec || {};
    arr = arr || {};
    const ov = overrideOf(arr, node.id);
    const length_m =
      ov.length_m != null && Number(ov.length_m) > 0 ? Number(ov.length_m) : Number(spec.length_m);
    const diameter_m =
      ov.diameter_m != null && Number(ov.diameter_m) > 0 ? Number(ov.diameter_m) : Number(spec.diameter_m);
    const inclination_deg = thetaOf(node, arr, ov);
    const azim_deg = azimOf(node, arr, ov);
    return {
      id: node.id,
      row: node.row,
      col: node.col,
      x: node.x,
      y: node.y,
      length_m: length_m,
      diameter_m: diameter_m,
      inclination_deg: inclination_deg,
      azim_deg: azim_deg,
      spec: Object.assign({}, spec, { length_m: length_m, diameter_m: diameter_m }),
    };
  }

  return { nodes: nodes, instance: instance, cosInclination: cosInclination };
})();
