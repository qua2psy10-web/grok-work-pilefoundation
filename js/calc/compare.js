window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.compare = (function () {
  const NOTE = "概算であり正式積算ではない";

  const STEEL = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };

  const SCENARIOS = [
    {
      name: "場所打ち",
      pileType: "cast_in_place_rc",
      method: "cast_in_place",
      diameter_m: 1.2,
      wallThickness_mm: null,
    },
    {
      name: "鋼管打込み",
      pileType: "steel_pipe",
      method: "driven_hammer",
      diameter_m: 0.8,
      wallThickness_mm: 12,
    },
    {
      name: "PHC プレボ",
      pileType: "phc",
      method: "pre_boring",
      diameter_m: 0.8,
      wallThickness_mm: null,
    },
  ];

  function mats() {
    return (window.PileFoundation.tables && window.PileFoundation.tables.materials) || {};
  }

  function cipDiameter(spec) {
    const d = Number(spec && spec.diameter_m);
    if (spec && spec.pileType === "cast_in_place_rc" && Number.isFinite(d) && d > 0) return d;
    return 1.2;
  }

  function pileCount(project) {
    const arr = (project && project.arrangement) || {};
    const arrangement = window.PileFoundation.calc && window.PileFoundation.calc.arrangement;
    if (arrangement && typeof arrangement.nodes === "function") {
      return arrangement.nodes(arr.rows, arr.cols, arr.spacingX_m, arr.spacingY_m, arr.omittedIds).length;
    }
    const n = (Number(arr.rows) || 0) * (Number(arr.cols) || 0);
    const omitted = Array.isArray(arr.omittedIds) ? arr.omittedIds.length : 0;
    return Math.max(n - omitted, 0);
  }

  function unitYenPerM(project, pileType) {
    const base = mats().unitCostYenPerM || {};
    const over = ((project && project.tableOverrides) || {}).unitCostYenPerM || {};
    const v = over[pileType] != null ? over[pileType] : base[pileType];
    return Number(v);
  }

  function costYen(project, pileType, length_m) {
    const unit = unitYenPerM(project, pileType);
    const n = pileCount(project);
    if (!Number.isFinite(unit) || !Number.isFinite(length_m) || !Number.isFinite(n)) return null;
    return unit * length_m * n;
  }

  function buildSpec(project, scenario) {
    const src = (project && project.pileSpec) || {};
    const m = mats();
    const diameter = scenario.pileType === "cast_in_place_rc" ? cipDiameter(src) : scenario.diameter_m;
    return Object.assign({}, src, {
      pileType: scenario.pileType,
      method: scenario.method,
      bearingType: "end_bearing",
      diameter_m: diameter,
      length_m: Number(src.length_m),
      wallThickness_mm: scenario.wallThickness_mm,
      rotaryBladeRatio: null,
      innerExcavationTip: null,
      E_kNm2: STEEL[scenario.pileType] ? (m.E_STEEL || 2.0e8) : (m.E_CONCRETE || 2.5e7),
    });
  }

  function scenarioName(scenario, spec) {
    if (scenario.pileType === "cast_in_place_rc") return "場所打ち φ" + spec.diameter_m;
    if (scenario.pileType === "steel_pipe") return "鋼管打込み D=0.8 t=12";
    return "PHC プレボ D=0.8";
  }

  function cloneProject(project, pileSpec) {
    return {
      version: project.version || 1,
      meta: project.meta,
      ground: project.ground,
      pileSpec: pileSpec,
      footing: project.footing,
      arrangement: project.arrangement,
      loadCases: project.loadCases,
      tableOverrides: project.tableOverrides,
    };
  }

  function permanentCase(result) {
    const cases = (result && result.cases) || [];
    for (let i = 0; i < cases.length; i++) {
      const lc = cases[i].loadCase;
      if (lc && lc.type === "permanent") return cases[i];
    }
    return cases[0] || null;
  }

  function runScenario(project, scenario) {
    const spec = buildSpec(project, scenario);
    const row = {
      name: scenarioName(scenario, spec),
      pileType: scenario.pileType,
      method: scenario.method,
      raPermanent: null,
      flags: [],
      costYen: costYen(project, scenario.pileType, spec.length_m),
      note: NOTE,
    };
    try {
      const result = window.PileFoundation.calc.design.run(cloneProject(project, spec));
      const perm = permanentCase(result);
      const ra = perm && perm.bearing ? perm.bearing.ra : null;
      row.raPermanent = Number.isFinite(ra) ? ra : null;
      row.flags = perm && perm.flags ? perm.flags.slice() : [];
    } catch (e) {
      row.note = e.message || String(e);
      row.raPermanent = null;
    }
    return row;
  }

  function run(project) {
    if (!project) return { rows: [], note: NOTE };
    const rows = SCENARIOS.map(function (scenario) {
      return runScenario(project, scenario);
    });
    return { rows: rows, note: NOTE };
  }

  return { run: run };
})();
