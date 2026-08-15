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

  return { nodes: nodes };
})();
