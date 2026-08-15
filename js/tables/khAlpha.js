window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.khAlpha = {
  methods: {
    n_value: { permanent: 1, seismic: 2, e0FromN: 2800 },
    plate: { permanent: 1, seismic: 2 },
    borehole: { permanent: 4, seismic: 8 },
    lab: { permanent: 4, seismic: 8 },
  },
  methodRow: function (method, overrides) {
    const base = this.methods[method] || this.methods.n_value;
    const ovRoot = overrides || {};
    const ov = ovRoot[method] || ovRoot.n_value || ovRoot;
    const out = {
      permanent: base.permanent,
      seismic: base.seismic,
      e0FromN: base.e0FromN,
    };
    if (ov && typeof ov === "object") {
      if (Number.isFinite(Number(ov.permanent))) out.permanent = Number(ov.permanent);
      if (Number.isFinite(Number(ov.seismic))) out.seismic = Number(ov.seismic);
      if (Number.isFinite(Number(ov.e0FromN))) out.e0FromN = Number(ov.e0FromN);
    }
    return out;
  },
  alpha: function (method, loadType, overrides) {
    const m = this.methodRow(method, overrides);
    const short = loadType !== "permanent" && loadType !== "temperature";
    return short ? m.seismic : m.permanent;
  },
};
