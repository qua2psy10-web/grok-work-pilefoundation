window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.pileHead = (function () {
  const STEEL = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function check(opts) {
    opts = opts || {};
    const spec = opts.spec || {};
    const footing = opts.footing || {};

    if (spec.headJoint === "hinge") {
      return { skipped: true, reason: "ヒンジ結合のため杭頭結合照査なし" };
    }

    const D_m = num(spec.diameter_m, 0);
    const Df = num(footing.thickness_m, 0) || 1.5;
    const fck = footing.fck_Nmm2 == null ? 24 : Number(footing.fck_Nmm2);
    const P_kN = num(opts.P_kN, 0);
    const H_kN = num(opts.H_kN, 0);
    const M_kNm = num(opts.M_kNm, 0);

    // H24 押抜きせん断は杭軸力 P（水平力 H ではない）
    const punchArea_m2 = Math.PI * (D_m + Df) * Df;
    const tau_p = punchArea_m2 ? (Math.abs(P_kN) / punchArea_m2) / 1000 : 0;

    const Ap_m2 = Math.PI * D_m * D_m / 4;
    const sigma_b = Ap_m2 ? (P_kN / Ap_m2) / 1000 : 0;

    const T = window.PileFoundation.tables.allowableStress;
    const ph = T.pileHead || {};
    const tau_pa = num(ph.tauP, 0.6);
    const sigmaBRef = num(ph.sigmaB, 8);
    const ca = T.sigmaCa(fck);
    const caRef = T.sigmaCa(24);
    const sigma_ba = caRef ? sigmaBRef * (ca / caRef) : sigmaBRef;

    const stubSpec = Object.assign({}, spec, {
      pileType: STEEL[spec.pileType] ? "cast_in_place_rc" : spec.pileType,
      fck_Nmm2: fck,
    });
    const virtual = window.PileFoundation.calc.section.check({
      spec: stubSpec,
      loadType: opts.loadType,
      P_kN: P_kN,
      M_kNm: M_kNm,
      H_kN: H_kN,
    });

    const ok_punch = Math.abs(tau_p) <= tau_pa + 1e-12;
    const ok_bearing = Math.abs(sigma_b) <= sigma_ba + 1e-12;
    let ok_virtual = null;
    if (virtual.checkApplicable) {
      ok_virtual = Boolean(virtual.ok_c) && (virtual.ok_s == null || Boolean(virtual.ok_s));
    }

    return {
      skipped: false,
      tau_p: tau_p,
      sigma_b: sigma_b,
      sigma_c: virtual.sigma_c,
      sigma_s: virtual.sigma_s,
      tau_pa: tau_pa,
      sigma_ba: sigma_ba,
      ok_punch: ok_punch,
      ok_bearing: ok_bearing,
      ok_virtual: ok_virtual,
      flags: [],
    };
  }

  return { check: check };
})();
