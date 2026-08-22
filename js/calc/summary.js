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
      push.push(axialPushOk(b, p.P));
      pull.push(axialPullOk(b, p.P));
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

  return { combine: combine, evaluate: evaluate };
})();
