window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.section = (function () {
  const STEEL = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };
  const PRECAST = {
    phc: true,
    sc: true,
  };
  const N_TRANSFORM = 15;

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function isL2(loadType) {
    const sf = window.PileFoundation.tables.safetyFactors;
    if (sf && sf.group) return sf.group(loadType) === "l2";
    return loadType === "seismic_l2_t1" || loadType === "seismic_l2_t2";
  }

  function rebarArea(dia_mm) {
    const table = window.PileFoundation.tables.allowableStress.rebarArea_mm2;
    const key = "D" + Number(dia_mm);
    if (table[key] != null) return table[key];
    return 0;
  }

  function circularRc(spec, loadType, P_N, M_Nmm, H_N) {
    const T = window.PileFoundation.tables.allowableStress;
    const D_mm = num(spec.diameter_m, 0) * 1000;
    const cover = num(spec.cover_mm, 100);
    const rebarDia = num(spec.rebarDia_mm, 29);
    const rebarCount = num(spec.rebarCount, 16);
    const As_mm2 = rebarCount * rebarArea(rebarDia);
    const Ac = Math.PI * D_mm * D_mm / 4;
    const I_conc = Math.PI * Math.pow(D_mm, 4) / 64;
    const r = D_mm / 2 - cover - rebarDia / 2;
    const I_s = As_mm2 * r * r / 2;
    const Itr = I_conc + (N_TRANSFORM - 1) * I_s;
    const Atr = Ac + (N_TRANSFORM - 1) * As_mm2;
    const axial = Atr ? P_N / Atr : 0;
    const sigma_c = axial + (Itr ? M_Nmm * (D_mm / 2) / Itr : 0);
    const sigma_s = N_TRANSFORM * (axial + (Itr ? M_Nmm * r / Itr : 0));
    const tau = Ac ? H_N / Ac : 0;
    const fck = spec.fck_Nmm2 == null ? 24 : Number(spec.fck_Nmm2);
    const grade = spec.rebarGrade || "SD345";
    return {
      sigma_c: sigma_c,
      sigma_s: sigma_s,
      tau: tau,
      sigma_ca: T.sigmaCa(fck),
      sigma_sa: T.sigmaSa(grade, loadType),
    };
  }

  function steelTube(spec, P_N, M_Nmm, H_N, loadType) {
    const T = window.PileFoundation.tables.allowableStress;
    const soil = window.PileFoundation.calc.soil;
    const D_m = num(spec.diameter_m, 0);
    const t_mm = num(spec.wallThickness_mm, 0);
    const corr_mm = spec.corrosionAllowance_mm == null ? 1 : Number(spec.corrosionAllowance_mm);
    const A_m2 = soil.steelArea(D_m, t_mm, corr_mm);
    const A_mm2 = A_m2 * 1e6;
    const D_mm = D_m * 1000;
    const tEff_mm = Math.max(t_mm - corr_mm, 0);
    const Di_mm = D_mm - 2 * tEff_mm;
    const I_mm4 = Math.PI / 64 * (Math.pow(D_mm, 4) - Math.pow(Math.max(Di_mm, 0), 4));
    const Z_mm3 = D_mm ? I_mm4 / (D_mm / 2) : 0;
    const axial = A_mm2 ? P_N / A_mm2 : 0;
    const flex = Z_mm3 ? M_Nmm / Z_mm3 : 0;
    const sigma = Math.abs(axial) + Math.abs(flex);
    const tau = A_mm2 ? 2 * H_N / A_mm2 : 0;
    const sigma_a = T.steelSigmaA(loadType);
    const tau_a = T.steelTauA(loadType);
    return {
      sigma: sigma,
      sigma_c: sigma,
      sigma_s: null,
      tau: tau,
      sigma_ca: sigma_a,
      sigma_sa: sigma_a,
      tau_a: tau_a,
    };
  }

  function check(opts) {
    opts = opts || {};
    const spec = opts.spec || {};
    const loadType = opts.loadType;
    const P_N = num(opts.P_kN, 0) * 1000;
    const M_Nmm = num(opts.M_kNm, 0) * 1e6;
    const H_N = num(opts.H_kN, 0) * 1000;
    const checkApplicable = !isL2(loadType);
    const flags = [];
    const pileType = spec.pileType;
    const approximate = Boolean(PRECAST[pileType]);

    let stresses;
    if (STEEL[pileType]) {
      stresses = steelTube(spec, P_N, M_Nmm, H_N, loadType);
    } else {
      stresses = circularRc(spec, loadType, P_N, M_Nmm, H_N);
    }

    if (approximate) {
      flags.push("PHC / SC の詳細断面が略算");
    }
    if (!checkApplicable) {
      flags.push("L2 は非線形照査が必要、本ツールは断面力参考");
    }

    let ok_c = null;
    let ok_s = null;
    let ok_tau = null;
    if (checkApplicable) {
      if (STEEL[pileType]) {
        ok_c = Math.abs(stresses.sigma_c) <= stresses.sigma_ca + 1e-12;
        ok_s = null;
        ok_tau = Math.abs(stresses.tau) <= stresses.tau_a + 1e-12;
      } else {
        ok_c = Math.abs(stresses.sigma_c) <= stresses.sigma_ca + 1e-12;
        ok_s = Math.abs(stresses.sigma_s) <= stresses.sigma_sa + 1e-12;
        ok_tau = Number.isFinite(stresses.tau);
      }
    }

    return {
      checkApplicable: checkApplicable,
      approximate: approximate,
      sigma_c: stresses.sigma_c,
      sigma_s: stresses.sigma_s,
      sigma: stresses.sigma,
      tau: stresses.tau,
      sigma_ca: stresses.sigma_ca,
      sigma_sa: stresses.sigma_sa,
      ok_c: ok_c,
      ok_s: ok_s,
      ok_tau: ok_tau,
      flags: flags,
    };
  }

  return { check: check };
})();
