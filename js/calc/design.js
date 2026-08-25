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
    const instances = nodes.map(function (node) {
      return PF.calc.arrangement.instance(node, spec, arr);
    });
    let maxD = Number(spec.diameter_m) || 0;
    instances.forEach(function (inst) {
      if (inst.diameter_m > maxD) maxD = inst.diameter_m;
    });
    const spacing = PF.calc.spacing.check({
      spacingX_m: arr.spacingX_m,
      spacingY_m: arr.spacingY_m,
      diameter_m: maxD,
    });
    const layout = PF.calc.spacing.layout({
      layers: layers,
      headDepth_m: footing.depthGL_m,
      length_m: spec.length_m,
      diameter_m: spec.diameter_m,
      footing: footing,
      nodes: nodes,
      piles: instances,
    });

    const head = footing.depthGL_m;
    const gwl = ground.groundWaterLevel_m;
    const tableOverrides = project.tableOverrides || {};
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

      const bearingCache = {};
      function bearingOf(inst) {
        const key = inst.length_m + "|" + inst.diameter_m + "|" + inst.inclination_deg;
        if (!bearingCache[key]) {
          bearingCache[key] = PF.calc.bearing.calculate({
            spec: inst.spec,
            footing: footing,
            layers: layers,
            loadType: lc.type,
            deByLayerId: deByLayerId,
            gwl_m: gwl,
            tableOverrides: tableOverrides,
            inclination_deg: inst.inclination_deg,
          });
        }
        return bearingCache[key];
      }
      const springCache = {};
      function springsOf(inst) {
        const key = String(inst.diameter_m);
        if (!springCache[key]) {
          const Ii = pileI(inst.spec);
          springCache[key] = PF.calc.springs.calculate({
            D: inst.diameter_m,
            E: spec.E_kNm2,
            I: Ii,
            layers: layers,
            head: head,
            loadType: lc.type,
            headJoint: spec.headJoint,
            khAlphaOverrides: tableOverrides.khAlpha,
          });
        }
        return springCache[key];
      }

      const defaultInst = PF.calc.arrangement.instance(
        { id: "_default", x: 0, y: 0 },
        spec,
        { inclination_deg: arr.inclination_deg, inclination_dir: "x" }
      );
      const bearing = bearingOf(defaultInst);
      const springs = springsOf(defaultInst);

      const groupNodes = instances.map(function (inst) {
        const b = bearingOf(inst);
        const s = springsOf(inst);
        return {
          id: inst.id,
          x: inst.x,
          y: inst.y,
          kv: b.kv,
          K1: s.K1,
          K2: s.K2,
          K4: s.K4,
          inclination_deg: inst.inclination_deg,
          azim_deg: inst.azim_deg,
        };
      });

      const group = PF.calc.displacement.solveGroup({
        nodes: groupNodes,
        kv: bearing.kv,
        springs: springs,
        V: lc.V_kN,
        Hx: lc.Hx_kN,
        Hy: lc.Hy_kN,
        Mx: lc.Mx_kNm,
        My: lc.My_kNm,
      });

      const dispX = {
        dv: group.uz,
        dh: group.ux,
        rotation: group.ry,
        piles: group.piles,
        flags: group.flags,
      };
      const dispY = {
        dv: group.uz,
        dh: group.uy,
        rotation: group.rx,
        piles: group.piles,
        flags: group.flags,
      };

      const instById = {};
      instances.forEach(function (inst) {
        instById[inst.id] = inst;
      });
      const piles = group.piles.map(function (p) {
        const inst = instById[p.id] || PF.calc.arrangement.instance({ id: p.id, x: p.x, y: p.y }, spec, arr);
        const bPile = bearingOf(inst);
        const sPile = springsOf(inst);
        const Ii = pileI(inst.spec);
        const EIi = spec.E_kNm2 * Ii;
        const gov = Math.abs(p.My) >= Math.abs(p.Mx) ? "x" : "y";
        const chang = PF.calc.chang.profile({
          H: p.H,
          M: p.M,
          beta: sPile.beta,
          EI: EIi,
          kH: sPile.kH,
          D: inst.diameter_m,
          length: inst.length_m,
          K1: sPile.K1,
          K2: sPile.K2,
          K4: sPile.K4,
        });
        const section = PF.calc.section.check({
          spec: inst.spec,
          loadType: lc.type,
          P_kN: p.P,
          M_kNm: p.M,
          H_kN: p.H,
        });
        const pileHead = PF.calc.pileHead.check({
          spec: inst.spec,
          footing: footing,
          loadType: lc.type,
          P_kN: p.P,
          H_kN: p.H,
          M_kNm: p.M,
        });
        return {
          id: p.id,
          x: p.x,
          y: p.y,
          P: p.P,
          Fz: p.Fz,
          H: p.H,
          Hx: p.Hx,
          Hy: p.Hy,
          M: p.M,
          Mx: p.Mx,
          My: p.My,
          dv: p.dv,
          dhx: p.dhx,
          dhy: p.dhy,
          length_m: inst.length_m,
          diameter_m: inst.diameter_m,
          inclination_deg: inst.inclination_deg,
          azim_deg: inst.azim_deg,
          kv: bPile.kv,
          bearing: bPile,
          springs: sPile,
          governing: gov,
          xDir: { P: p.P, H: p.Hx, M: p.My, dv: p.dv, dh: p.dhx },
          yDir: { P: p.P, H: p.Hy, M: p.Mx, dv: p.dv, dh: p.dhy },
          chang: chang,
          section: section,
          pileHead: pileHead,
        };
      });

      const flags = [];
      if (!spacing.ok) flags.push("杭中心間隔が 2.5D 未満");
      if (!layout.embedment.ok) flags.push("支持層への根入れが 1D 未満");
      if (!layout.edge.skipped && !layout.edge.ok) flags.push("外周杭とフーチング縁の離れが 1D 未満");
      Object.keys(bearingCache).forEach(function (k) {
        (bearingCache[k].flags || []).forEach(function (f) {
          pushUnique(flags, f);
        });
      });
      if (isL2(lc.type)) flags.push("L2 は許容支持力・許容応力度の対象外");
      const dh_m = Number(group.dh) || 0;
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
        group: group,
        displacement: {
          dh_m: dh_m,
          dh_mm: dh_mm,
          uz_mm: (Number(group.uz) || 0) * 1000,
          ux_mm: (Number(group.ux) || 0) * 1000,
          uy_mm: (Number(group.uy) || 0) * 1000,
          rx: group.rx,
          ry: group.ry,
          rz: group.rz,
          allow_mm: allow_mm,
          ok: dispOk,
        },
        piles: piles,
        flags: flags,
      };
    });

    return {
      project: project,
      nodes: nodes,
      instances: instances,
      spacing: spacing,
      layout: layout,
      cases: cases,
    };
  }

  return { run: run };
})();
