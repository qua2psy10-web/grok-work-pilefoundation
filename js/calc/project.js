window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.project = (function () {
  const ALLOWED = {
    cast_in_place_rc: ["cast_in_place"],
    steel_pipe: ["driven_hammer", "driven_vibro", "inner_excavation", "rotary"],
    phc: ["driven_hammer", "pre_boring", "inner_excavation"],
    sc: ["inner_excavation", "pre_boring"],
    steel_soil_cement: ["soil_cement"],
    rotary_steel: ["rotary"],
  };

  const LOAD_TYPES = ["permanent", "wind", "temperature", "seismic_l1", "seismic_l2_t1", "seismic_l2_t2"];

  function isAllowedCombo(pileType, method) {
    return Boolean(ALLOWED[pileType] && ALLOWED[pileType].indexOf(method) !== -1);
  }

  function finitePositive(x, name) {
    if (!Number.isFinite(x) || x <= 0) {
      throw new Error(name + "は 0 より大きい有限値で入力してください");
    }
  }

  const INCL_DIRS = { x: true, "-x": true, y: true, "-y": true, "outward-x": true, "outward-y": true };

  function normalizeInclDir(dir) {
    const s = dir == null || dir === "" ? "x" : String(dir);
    return INCL_DIRS[s] ? s : "x";
  }

  function normalizeOverrides(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    Object.keys(raw).forEach(function (id) {
      const o = raw[id];
      if (!o || typeof o !== "object") return;
      const rec = {};
      if (o.length_m != null && Number(o.length_m) > 0) rec.length_m = Number(o.length_m);
      if (o.diameter_m != null && Number(o.diameter_m) > 0) rec.diameter_m = Number(o.diameter_m);
      if (o.inclination_deg != null && Number.isFinite(Number(o.inclination_deg))) {
        rec.inclination_deg = Number(o.inclination_deg);
      }
      if (o.azim_deg != null && Number.isFinite(Number(o.azim_deg))) rec.azim_deg = Number(o.azim_deg);
      if (Object.keys(rec).length) out[id] = rec;
    });
    return out;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== "object") throw new Error("案件データがありません");
    const version = raw.version == null ? 1 : raw.version;
    if (version !== 1) throw new Error("未対応の version です: " + version);

    const ground = raw.ground || {};
    const layersIn = Array.isArray(ground.layers) ? ground.layers : [];
    if (layersIn.length === 0) throw new Error("地盤層を少なくとも 1 層入力してください");

    const layers = layersIn.map(function (layer, i) {
      const thickness = Number(layer.thickness_m);
      finitePositive(thickness, "層厚");
      const nValue = Number(layer.nValue);
      if (!Number.isFinite(nValue) || nValue < 0) throw new Error("N値は 0 以上の有限値で入力してください");
      return {
        id: layer.id || "L" + (i + 1),
        name: layer.name || "層" + (i + 1),
        thickness_m: thickness,
        soilType: layer.soilType || "sand",
        nValue: nValue,
        gamma_kNm3: Number(layer.gamma_kNm3),
        gammaSat_kNm3: Number(layer.gammaSat_kNm3),
        cohesion_kNm2: layer.cohesion_kNm2 == null ? null : Number(layer.cohesion_kNm2),
        phi_deg: layer.phi_deg == null ? null : Number(layer.phi_deg),
        fc_pct: layer.fc_pct == null ? null : Number(layer.fc_pct),
        d50_mm: layer.d50_mm == null ? null : Number(layer.d50_mm),
        liquefiable: Boolean(layer.liquefiable),
        consolidating: Boolean(layer.consolidating),
      };
    });

    const spec = raw.pileSpec || {};
    finitePositive(Number(spec.diameter_m), "杭径");
    finitePositive(Number(spec.length_m), "杭長");
    if (!isAllowedCombo(spec.pileType, spec.method)) {
      throw new Error("杭種と施工法の組み合わせが対象外です");
    }
    if (spec.method === "rotary" && spec.rotaryBladeRatio !== 1.5 && spec.rotaryBladeRatio !== 2.0) {
      throw new Error("回転杭は羽根比（1.5 または 2.0）を入力してください");
    }
    if (spec.method === "inner_excavation" && spec.innerExcavationTip !== "final_blow" && spec.innerExcavationTip !== "cement_milk") {
      throw new Error("中掘り杭は先端処理を入力してください");
    }

    const footing = raw.footing || {};
    if (!Number.isFinite(Number(footing.depthGL_m))) throw new Error("フーチング底面深度を入力してください");

    const arr = raw.arrangement || {};
    const rows = Number(arr.rows);
    const cols = Number(arr.cols);
    finitePositive(rows, "杭配置の行数");
    finitePositive(cols, "杭配置の列数");
    finitePositive(Number(arr.spacingX_m), "杭間隔 X");
    finitePositive(Number(arr.spacingY_m), "杭間隔 Y");

    const loadCases = Array.isArray(raw.loadCases) ? raw.loadCases : [];
    if (loadCases.length === 0) throw new Error("荷重ケースを少なくとも 1 件入力してください");
    loadCases.forEach(function (lc) {
      if (LOAD_TYPES.indexOf(lc.type) === -1) throw new Error("未知の荷重種別です: " + lc.type);
    });

    return {
      version: 1,
      meta: Object.assign({ projectName: "", bridgeName: "", location: "", author: "", date: "", notes: "" }, raw.meta || {}),
      ground: {
        groundWaterLevel_m: Number(ground.groundWaterLevel_m),
        groundType: ground.groundType || "II",
        khL1: Number(ground.khL1),
        khL2t1: Number(ground.khL2t1),
        khL2t2: Number(ground.khL2t2),
        layers: layers,
      },
      pileSpec: {
        pileType: spec.pileType,
        method: spec.method,
        bearingType: spec.bearingType || "end_bearing",
        diameter_m: Number(spec.diameter_m),
        length_m: Number(spec.length_m),
        wallThickness_mm: spec.wallThickness_mm == null ? null : Number(spec.wallThickness_mm),
        corrosionAllowance_mm: spec.corrosionAllowance_mm == null ? 1 : Number(spec.corrosionAllowance_mm),
        rotaryBladeRatio: spec.rotaryBladeRatio == null ? null : Number(spec.rotaryBladeRatio),
        innerExcavationTip: spec.innerExcavationTip || null,
        E_kNm2: Number(spec.E_kNm2) || (spec.pileType === "steel_pipe" || spec.pileType === "rotary_steel" || spec.pileType === "steel_soil_cement" ? 2.0e8 : 2.5e7),
        fck_Nmm2: spec.fck_Nmm2 == null ? 24 : Number(spec.fck_Nmm2),
        rebarGrade: spec.rebarGrade || "SD345",
        rebarDia_mm: spec.rebarDia_mm == null ? 29 : Number(spec.rebarDia_mm),
        rebarCount: spec.rebarCount == null ? 16 : Number(spec.rebarCount),
        cover_mm: spec.cover_mm == null ? 100 : Number(spec.cover_mm),
        stirrupDia_mm: spec.stirrupDia_mm == null ? 16 : Number(spec.stirrupDia_mm),
        stirrupPitch_mm: spec.stirrupPitch_mm == null ? 150 : Number(spec.stirrupPitch_mm),
        headJoint: spec.headJoint || "rigid",
        soilCementDiameter_m: spec.soilCementDiameter_m == null ? Number(spec.diameter_m) : Number(spec.soilCementDiameter_m),
        dispAllowPermanent_mm: spec.dispAllowPermanent_mm == null ? 15 : Number(spec.dispAllowPermanent_mm),
        dispAllowSeismic_mm: spec.dispAllowSeismic_mm == null ? 15 : Number(spec.dispAllowSeismic_mm),
      },
      footing: {
        Lx_m: Number(footing.Lx_m) || 0,
        Ly_m: Number(footing.Ly_m) || 0,
        thickness_m: Number(footing.thickness_m) || 0,
        depthGL_m: Number(footing.depthGL_m),
        embedment_m: Number(footing.embedment_m) || 0,
        fck_Nmm2: footing.fck_Nmm2 == null ? 24 : Number(footing.fck_Nmm2),
        gamma_kNm3: footing.gamma_kNm3 == null ? 24.5 : Number(footing.gamma_kNm3),
      },
      arrangement: {
        rows: rows,
        cols: cols,
        spacingX_m: Number(arr.spacingX_m),
        spacingY_m: Number(arr.spacingY_m),
        inclination_deg: Number(arr.inclination_deg) || 0,
        inclination_dir: normalizeInclDir(arr.inclination_dir),
        omittedIds: Array.isArray(arr.omittedIds) ? arr.omittedIds.slice() : [],
        specOverrides: normalizeOverrides(arr.specOverrides),
      },
      loadCases: loadCases.map(function (lc, i) {
        return {
          id: lc.id || "C" + (i + 1),
          name: lc.name || lc.type,
          type: lc.type,
          V_kN: Number(lc.V_kN) || 0,
          Hx_kN: Number(lc.Hx_kN) || 0,
          Hy_kN: Number(lc.Hy_kN) || 0,
          Mx_kNm: Number(lc.Mx_kNm) || 0,
          My_kNm: Number(lc.My_kNm) || 0,
        };
      }),
      tableOverrides: raw.tableOverrides || {},
    };
  }

  return { ALLOWED, LOAD_TYPES, isAllowedCombo, normalize };
})();
