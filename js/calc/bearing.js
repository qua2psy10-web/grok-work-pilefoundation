window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};

window.PileFoundation.calc.bearing = (function () {
  const STEEL = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };

  function layerAtTip(layers, tipDepth) {
    let hit = null;
    (layers || []).forEach(function (layer) {
      if (tipDepth >= layer.depthTop && tipDepth <= layer.depthBottom) {
        hit = layer;
      }
    });
    if (hit) return hit;
    const list = layers || [];
    return list.length ? list[list.length - 1] : null;
  }

  function calculate(opts) {
    opts = opts || {};
    const spec = opts.spec || {};
    const footing = opts.footing || {};
    const layers = opts.layers || [];
    const loadType = opts.loadType;
    const deByLayerId = opts.deByLayerId || {};
    const gwl_m = opts.gwl_m;
    const tableOverrides = opts.tableOverrides || {};

    const PF = window.PileFoundation;
    const soil = PF.calc.soil;
    const tables = PF.tables;

    const D = Number(spec.diameter_m);
    const L = Number(spec.length_m);
    const head = Number(footing.depthGL_m);
    const inclination_deg = opts.inclination_deg != null ? Number(opts.inclination_deg) : 0;
    const cosI = soil.cosInclination ? soil.cosInclination(inclination_deg) : Math.cos((inclination_deg * Math.PI) / 180);
    const tip = head + L * cosI;

    const nTipResult = soil.tipAverageN(layers, tip, D);
    const tipLayer = layerAtTip(layers, tip);
    const soilType = tipLayer && tipLayer.soilType ? tipLayer.soilType : "sand";

    const qdLookup = tables.qd.lookup({
      method: spec.method,
      soilType: soilType,
      nValue: nTipResult.nValue,
      rotaryBladeRatio: spec.rotaryBladeRatio,
      innerExcavationTip: spec.innerExcavationTip,
      overrides: tableOverrides.qd,
    });

    const ap = soil.tipArea({
      pileType: spec.pileType,
      method: spec.method,
      diameter_m: D,
      rotaryBladeRatio: spec.rotaryBladeRatio,
      soilCementDiameter_m: spec.soilCementDiameter_m,
    });

    const qd = qdLookup.qd;
    const qp = spec.bearingType === "friction" ? 0 : qd * ap;

    const segs = soil.skinSegments(layers, head, L, D, inclination_deg);
    const U = Math.PI * D;
    const skinBreakdown = [];
    let qs = 0;
    segs.forEach(function (seg) {
      const fiResult = tables.skinFriction.fi({
        method: spec.method,
        soilType: seg.soilType,
        nValue: seg.nValue,
        cohesion: seg.cohesion_kNm2,
        overrides: tableOverrides.skinFriction,
      });
      const de = deByLayerId[seg.layerId] != null ? Number(deByLayerId[seg.layerId]) : 1;
      const fi = fiResult.fi;
      const fiUsed = fi * de;
      qs += U * fiUsed * seg.length_m;
      skinBreakdown.push({
        layerId: seg.layerId,
        length_m: seg.length_m,
        fi: fi,
        de: de,
        fiUsed: fiUsed,
      });
    });

    const ru = qp + qs;

    const nsfInfo = soil.nsfSegments(layers, head, L, D, inclination_deg);
    const nsfBreakdown = [];
    let pn = 0;
    nsfInfo.segments.forEach(function (seg) {
      const fiResult = tables.skinFriction.fi({
        method: spec.method,
        soilType: seg.soilType,
        nValue: seg.nValue,
        cohesion: seg.cohesion_kNm2,
        overrides: tableOverrides.skinFriction,
      });
      const fi = fiResult.fi;
      pn += U * fi * seg.length_m;
      nsfBreakdown.push({
        layerId: seg.layerId,
        length_m: seg.length_m,
        fi: fi,
        overlapTop: seg.overlapTop,
        overlapBottom: seg.overlapBottom,
      });
    });

    const steel = Boolean(STEEL[spec.pileType]);
    let weightArea;
    let steelArea_m2;
    if (steel) {
      weightArea = soil.steelArea(D, spec.wallThickness_mm, spec.corrosionAllowance_mm);
      steelArea_m2 = weightArea;
    } else {
      weightArea = (Math.PI / 4) * D * D;
    }

    const gamma = steel ? tables.materials.GAMMA_STEEL : tables.materials.GAMMA_CONCRETE;
    const wp = soil.effectivePileWeight({
      pileType: spec.pileType,
      area_m2: weightArea,
      length_m: L,
      headDepth_m: head,
      gwl_m: gwl_m,
      gamma_kNm3: gamma,
      gammaW: tables.materials.GAMMA_W,
      inclination_deg: inclination_deg,
    });

    const nPush = tables.safetyFactors.pushN(loadType, tableOverrides.safetyFactors);
    const nPull = tables.safetyFactors.pullN(loadType, tableOverrides.safetyFactors);

    let ra = null;
    let raApplicable = false;
    if (nPush != null) {
      ra = ru / nPush - wp;
      raApplicable = true;
    }

    let pta = null;
    let ptaApplicable = false;
    if (nPull != null) {
      pta = qs / nPull + wp;
      ptaApplicable = true;
    }

    const aKv = tables.kvCoeff.a(spec.pileType, L, D);
    const aShaft = (Math.PI / 4) * D * D;
    const kv = aKv * (aShaft * Number(spec.E_kNm2) / L);

    const flags = [];
    if (L - D < L) {
      flags.push("先端から上方 1D 区間の周面摩擦は計上しない");
    }
    if (!qdLookup.applicable) {
      flags.push("H24 表の適用外、要別途検討");
    }
    if (nsfInfo.applied) {
      flags.push(
        "負の周面摩擦（参考）Pn を押込みに加算。中立点は圧密層下端。許容支持力 Ra の式は変えない"
      );
    } else if (nsfInfo.neutral_m != null) {
      flags.push("圧密層はあるが杭周面（先端 1D 控除後）と交差しない");
    }

    return {
      qd: qd,
      nTip: nTipResult.nValue,
      ap: ap,
      areaKind: qdLookup.areaKind,
      qp: qp,
      qs: qs,
      pn: pn,
      nsfApplied: Boolean(nsfInfo.applied),
      nsfNeutral_m: nsfInfo.neutral_m,
      nsfNeutralId: nsfInfo.neutralId,
      nsfBreakdown: nsfBreakdown,
      ru: ru,
      wp: wp,
      ra: ra,
      pta: pta,
      raApplicable: raApplicable,
      ptaApplicable: ptaApplicable,
      nPush: nPush,
      nPull: nPull,
      kv: kv,
      aKv: aKv,
      steelArea_m2: steelArea_m2,
      skinBreakdown: skinBreakdown,
      flags: flags,
      applicableQd: Boolean(qdLookup.applicable),
      inclination_deg: inclination_deg,
      tipDepth_m: tip,
    };
  }

  return { calculate: calculate };
})();
