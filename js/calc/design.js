window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.design = (function () {
  const STEEL = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };

  function isSeismic(type) {
    return type === "seismic_l1" || type === "seismic_l2_t1" || type === "seismic_l2_t2";
  }

  function isL2(type) {
    return type === "seismic_l2_t1" || type === "seismic_l2_t2";
  }

  function khForCase(ground, type) {
    if (type === "seismic_l1") return Number(ground.khL1) || 0;
    if (type === "seismic_l2_t1") return Number(ground.khL2t1) || 0;
    if (type === "seismic_l2_t2") return Number(ground.khL2t2) || 0;
    return 0;
  }

  function pileI(spec) {
    const D = Number(spec.diameter_m);
    if (STEEL[spec.pileType]) {
      const t_mm = Number(spec.wallThickness_mm) || 0;
      const corr = spec.corrosionAllowance_mm == null ? 1 : Number(spec.corrosionAllowance_mm);
      const tEff_m = Math.max(t_mm - corr, 0) / 1000;
      const Di = D - 2 * tEff_m;
      return Math.PI / 64 * (Math.pow(D, 4) - Math.pow(Math.max(Di, 0), 4));
    }
    return Math.PI * Math.pow(D, 4) / 64;
  }

  function nHeadValue(soil, layers, head) {
    const n = soil.weightedN(layers, head, head + 1);
    if (n > 0) return n;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (head >= layer.depthTop && head <= layer.depthBottom) {
        return Number(layer.nValue);
      }
    }
    return layers.length ? Number(layers[layers.length - 1].nValue) : 0;
  }

  function pickGoverning(px, py) {
    const mX = Math.abs(px.M);
    const mY = Math.abs(py.M);
    if (mY > mX + 1e-12) return { dir: "y", pile: py };
    if (mX > mY + 1e-12) return { dir: "x", pile: px };
    if (Math.abs(py.H) > Math.abs(px.H)) return { dir: "y", pile: py };
    return { dir: "x", pile: px };
  }

  function pushUnique(flags, value) {
    if (value && flags.indexOf(value) === -1) flags.push(value);
  }

  function run(rawProject) {
    const PF = window.PileFoundation;
    const project = PF.calc.project.normalize(rawProject);
    const ground = project.ground;
    const spec = project.pileSpec;
    const footing = project.footing;
    const arr = project.arrangement;
    const layers = PF.calc.soil.buildLayers(ground.layers);
    const nodes = PF.calc.arrangement.nodes(
      arr.rows,
      arr.cols,
      arr.spacingX_m,
      arr.spacingY_m,
      arr.omittedIds
    );
    const spacing = PF.calc.spacing.check({
      spacingX_m: arr.spacingX_m,
      spacingY_m: arr.spacingY_m,
      diameter_m: spec.diameter_m,
    });
    const layout = PF.calc.spacing.layout({
      layers: layers,
      headDepth_m: footing.depthGL_m,
      length_m: spec.length_m,
      diameter_m: spec.diameter_m,
      footing: footing,
      nodes: nodes,
    });

    const D = spec.diameter_m;
    const I = pileI(spec);
    const EI = spec.E_kNm2 * I;
    const head = footing.depthGL_m;
    const nHead = nHeadValue(PF.calc.soil, layers, head);
    const gwl = ground.groundWaterLevel_m;
    const tableOverrides = project.tableOverrides || {};
    const nodesY = nodes.map(function (n) {
      return { id: n.id, x: n.y, y: n.x, row: n.row, col: n.col };
    });

    const cases = project.loadCases.map(function (lc) {
      const kh = khForCase(ground, lc.type);
      const liquefaction = PF.calc.liquefaction.evaluate({
        layers: layers,
        gwl_m: gwl,
        kh: kh,
        loadType: lc.type,
        overrides: tableOverrides.liquefaction,
      });

      const deByLayerId = {};
      if (isSeismic(lc.type)) {
        liquefaction.forEach(function (row) {
          deByLayerId[row.layerId] = row.de;
        });
      }

      const bearing = PF.calc.bearing.calculate({
        spec: spec,
        footing: footing,
        layers: layers,
        loadType: lc.type,
        deByLayerId: deByLayerId,
        gwl_m: gwl,
        tableOverrides: tableOverrides,
      });

      const springs = PF.calc.springs.calculate({
        D: D,
        E: spec.E_kNm2,
        I: I,
        nValue: nHead,
        loadType: lc.type,
        headJoint: spec.headJoint,
        khAlphaOverrides: tableOverrides.khAlpha,
      });

      const dispX = PF.calc.displacement.solveCase({
        nodes: nodes,
        kv: bearing.kv,
        springs: springs,
        V: lc.V_kN,
        H: lc.Hx_kN,
        M: lc.My_kNm,
        inclination_deg: arr.inclination_deg,
      });
      const dispY = PF.calc.displacement.solveCase({
        nodes: nodesY,
        kv: bearing.kv,
        springs: springs,
        V: lc.V_kN,
        H: lc.Hy_kN,
        M: lc.Mx_kNm,
        inclination_deg: arr.inclination_deg,
      });

      const byIdY = {};
      dispY.piles.forEach(function (p) {
        byIdY[p.id] = p;
      });

      const piles = dispX.piles.map(function (px) {
        const py = byIdY[px.id];
        const gov = pickGoverning(px, py);
        const g = gov.pile;
        const chang = PF.calc.chang.profile({
          H: g.H,
          M: g.M,
          beta: springs.beta,
          EI: EI,
          kH: springs.kH,
          D: D,
          length: spec.length_m,
          K1: springs.K1,
          K2: springs.K2,
          K4: springs.K4,
        });
        const section = PF.calc.section.check({
          spec: spec,
          loadType: lc.type,
          P_kN: g.P,
          M_kNm: g.M,
          H_kN: g.H,
        });
        const pileHead = PF.calc.pileHead.check({
          spec: spec,
          footing: footing,
          loadType: lc.type,
          P_kN: g.P,
          H_kN: g.H,
          M_kNm: g.M,
        });
        return {
          id: px.id,
          x: px.x,
          y: px.y,
          P: g.P,
          H: g.H,
          M: g.M,
          governing: gov.dir,
          xDir: { P: px.P, H: px.H, M: px.M, dv: px.dv, dh: px.dh },
          yDir: { P: py.P, H: py.H, M: py.M, dv: py.dv, dh: py.dh },
          chang: chang,
          section: section,
          pileHead: pileHead,
        };
      });

      const flags = [];
      if (!spacing.ok) flags.push("杭中心間隔が 2.5D 未満");
      if (!layout.embedment.ok) flags.push("支持層への根入れが 1D 未満");
      if (!layout.edge.skipped && !layout.edge.ok) flags.push("外周杭とフーチング縁の離れが 1D 未満");
      (bearing.flags || []).forEach(function (f) {
        pushUnique(flags, f);
      });
      if (isL2(lc.type)) flags.push("L2 は許容支持力・許容応力度の対象外");
      const dh_m = Math.hypot(Number(dispX.dh) || 0, Number(dispY.dh) || 0);
      const dh_mm = dh_m * 1000;
      const seismic = isSeismic(lc.type) || isL2(lc.type);
      const allow_mm = seismic
        ? (Number(spec.dispAllowSeismic_mm) || 15)
        : (Number(spec.dispAllowPermanent_mm) || 15);
      const dispOk = dh_mm <= allow_mm + 1e-9;
      if (!dispOk) flags.push("杭頭水平変位が許容 " + allow_mm + " mm を超える");
      (dispX.flags || []).forEach(function (f) {
        pushUnique(flags, f);
      });
      (dispY.flags || []).forEach(function (f) {
        pushUnique(flags, f);
      });

      return {
        loadCase: lc,
        liquefaction: liquefaction,
        bearing: bearing,
        springs: springs,
        dispX: dispX,
        dispY: dispY,
        displacement: { dh_m: dh_m, dh_mm: dh_mm, allow_mm: allow_mm, ok: dispOk },
        piles: piles,
        flags: flags,
      };
    });

    return {
      project: project,
      nodes: nodes,
      spacing: spacing,
      layout: layout,
      cases: cases,
    };
  }

  return { run: run };
})();
