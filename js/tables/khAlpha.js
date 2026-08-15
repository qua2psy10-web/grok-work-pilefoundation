window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};

window.PileFoundation.tables.khAlpha = {
  methods: {
    n_value: { permanent: 1, seismic: 2, e0FromN: 2800 },
    plate: { permanent: 1, seismic: 2 },
    borehole: { permanent: 4, seismic: 8 },
    lab: { permanent: 4, seismic: 8 },
  },
  alpha: function (method, loadType) {
    const m = this.methods[method] || this.methods.n_value;
    const short = loadType !== "permanent" && loadType !== "temperature";
    return short ? m.seismic : m.permanent;
  },
};
