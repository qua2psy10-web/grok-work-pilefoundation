window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.allowableStress = {
  rebarArea_mm2: { D13: 126.7, D16: 198.6, D19: 286.5, D22: 387.1, D25: 506.7, D29: 642.4, D32: 794.2, D35: 956.6 },
  sigmaCa: function (fck) { // N/mm2
    const t = { 18: 6, 21: 7, 24: 8, 27: 9, 30: 10 };
    return t[Number(fck)] != null ? t[Number(fck)] : Number(fck) / 3;
  },
  sigmaSa: function (grade, loadType) {
    const base = { SD295: 180, SD345: 180, SD390: 180, SD490: 215 };
    const b = base[grade] || 180;
    const short = loadType === "seismic_l1" || loadType === "wind";
    return short ? b * 1.5 : b;
  },
  steelSigmaA: function (loadType) {
    const base = 140; // N/mm2 reference SKK400
    const short = loadType === "seismic_l1" || loadType === "wind";
    return short ? base * 1.5 : base;
  },
  steelTauA: function (loadType) {
    const base = 80;
    const short = loadType === "seismic_l1" || loadType === "wind";
    return short ? base * 1.5 : base;
  },
  pileHead: {
    tauP: 0.6,   // punching reference N/mm2
    sigmaB: 8,   // bearing at fck=24; scales with footing fck like sigmaCa
  },
};
