window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.summary = (function () {
  function combine(values) {
    let saw = false;
    for (let i = 0; i < values.length; i++) {
      if (values[i] == null) continue;
      saw = true;
      if (values[i] === false) return false;
    }
    return saw ? true : null;
  }

  function axialPushOk(bearing, P) {
    if (!bearing || !bearing.raApplicable || bearing.ra == null) return null;
    if (!(P >= 0)) return null;
    const pn = bearing.nsfApplied ? Number(bearing.pn) || 0 : 0;
    return P + pn <= bearing.ra + 1e-9;
  }

  function axialPullOk(bearing, P) {
    if (!bearing || !bearing.ptaApplicable || bearing.pta == null) return null;
    if (!(P < 0)) return null;
    return Math.abs(P) <= bearing.pta + 1e-9;
  }

  function sectionOk(sec) {
    if (!sec || !sec.checkApplicable) return null;
    return combine([sec.ok_c, sec.ok_s, STEEL_TAU(sec)]);
  }

  function STEEL_TAU(sec) {
    if (sec.ok_s == null && sec.ok_tau != null) return sec.ok_tau;
    return null;
  }

  function pileHeadOk(h) {
    if (!h || h.skipped) return null;
    return combine([h.ok_punch, h.ok_bearing, h.ok_virtual]);
  }

  function caseRow(c) {
    const lc = (c && c.loadCase) || {};
    const b = (c && c.bearing) || {};
    const piles = (c && c.piles) || [];
    const push = [];
    const pull = [];
    const sect = [];
    const head = [];
    piles.forEach(function (p) {
      const bp = p.bearing || b;
      push.push(axialPushOk(bp, p.P));
      pull.push(axialPullOk(bp, p.P));
      sect.push(sectionOk(p.section));
      head.push(pileHeadOk(p.pileHead));
    });
    const bearing = combine(push);
    const pullout = combine(pull);
    const section = combine(sect);
    const pileHead = combine(head);
    const disp = c.displacement && c.displacement.ok;
    return {
      id: lc.id,
      name: lc.name || lc.id,
      type: lc.type,
      bearing: bearing,
      pullout: pullout,
      displacement: disp == null ? null : Boolean(disp),
      section: section,
      pileHead: pileHead,
      ok: combine([bearing, pullout, disp, section, pileHead]),
    };
  }

  function evaluate(result) {
    const layoutSrc = (result && result.layout) || {};
    const spacing = result && result.spacing ? result.spacing.ok : null;
    const embedment = layoutSrc.embedment ? layoutSrc.embedment.ok : null;
    const edge = layoutSrc.edge && !layoutSrc.edge.skipped ? layoutSrc.edge.ok : null;
    const layout = {
      spacing: spacing,
      embedment: embedment,
      edge: edge,
      ok: combine([spacing, embedment, edge]),
    };
    const cases = ((result && result.cases) || []).map(caseRow);
    const caseOk = combine(cases.map(function (row) {
      return row.ok;
    }));
    return {
      layout: layout,
      cases: cases,
      ok: combine([layout.ok, caseOk]),
    };
  }

  function listing(result) {
    const ev = evaluate(result);
    const rows = ((result && result.cases) || []).map(function (c, i) {
      const lc = c.loadCase || {};
      const b = c.bearing || {};
      const d = c.displacement || {};
      const piles = c.piles || [];
      let Pmax = null;
      let Pmin = null;
      let PmaxPn = null;
      let raMin = b.raApplicable ? b.ra : null;
      piles.forEach(function (p) {
        const P = Number(p.P);
        if (!Number.isFinite(P)) return;
        if (Pmax == null || P > Pmax) Pmax = P;
        if (Pmin == null || P < Pmin) Pmin = P;
        const bp = p.bearing || b;
        const pnP = bp.nsfApplied ? Number(bp.pn) || 0 : 0;
        const ppn = P >= 0 ? P + pnP : P;
        if (PmaxPn == null || ppn > PmaxPn) PmaxPn = ppn;
        if (bp.raApplicable && bp.ra != null && (raMin == null || bp.ra < raMin)) raMin = bp.ra;
      });
      const pn = b.nsfApplied ? Number(b.pn) || 0 : 0;
      const evRow = ev.cases[i] || {};
      return {
        id: lc.id,
        name: lc.name || lc.id,
        type: lc.type,
        V: lc.V_kN,
        Hx: lc.Hx_kN,
        Hy: lc.Hy_kN,
        Mx: lc.Mx_kNm,
        My: lc.My_kNm,
        ux_mm: d.ux_mm,
        uy_mm: d.uy_mm,
        uz_mm: d.uz_mm,
        df_mm: d.dh_mm,
        allow_mm: d.allow_mm,
        rx: d.rx,
        ry: d.ry,
        rz: d.rz,
        Pmax: Pmax,
        Pmin: Pmin,
        PmaxPn: PmaxPn != null ? PmaxPn : Pmax != null && Pmax >= 0 ? Pmax + pn : Pmax,
        ra: raMin,
        pta: b.ptaApplicable ? b.pta : null,
        pn: pn,
        bearing: evRow.bearing,
        pullout: evRow.pullout,
        displacement: evRow.displacement,
        section: evRow.section,
        pileHead: evRow.pileHead,
        ok: evRow.ok,
      };
    });
    return { layout: ev.layout, cases: ev.cases, ok: ev.ok, rows: rows };
  }

  return { combine: combine, evaluate: evaluate, listing: listing };
})();
