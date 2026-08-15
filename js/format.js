window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.format = (function () {
  function num(value, digits) {
    if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
      return "—";
    }
    const d = digits === undefined ? 2 : digits;
    return Number(value).toLocaleString("ja-JP", {
      minimumFractionDigits: 0,
      maximumFractionDigits: d,
    });
  }

  function fixed(value, digits) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    return Number(value).toFixed(digits);
  }

  function okNg(ok) {
    return ok ? "OK" : "NG";
  }

  function flagLabel(flag) {
    return flag ? "要確認" : "—";
  }

  return { num, fixed, okNg, flagLabel };
})();
