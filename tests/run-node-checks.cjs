const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const files = [
  "js/namespace.js",
  "js/format.js",
  "js/tables/materials.js",
  "js/tables/safetyFactors.js",
  "js/tables/qd.js",
  "js/tables/skinFriction.js",
  "js/tables/kvCoeff.js",
  "js/tables/khAlpha.js",
  "js/tables/liquefaction.js",
  "js/tables/allowableStress.js",
  "js/tables/spacing.js",
  "js/calc/project.js",
  "js/calc/soil.js",
  "js/calc/liquefaction.js",
  "js/calc/bearing.js",
  "js/calc/springs.js",
  "js/calc/arrangement.js",
  "js/calc/displacement.js",
  "js/calc/chang.js",
  "js/calc/section.js",
  "js/calc/pileHead.js",
  "js/calc/spacing.js",
  "js/calc/compare.js",
  "js/calc/design.js",
  "js/calc/summary.js",
  "js/calc/trial.js",
  "js/presets.js",
];

const context = { window: {}, console };
context.window = context;
vm.createContext(context);

for (const f of files) {
  const code = fs.readFileSync(path.join(root, f), "utf8");
  vm.runInContext(code, context, { filename: f });
}

const PF = context.window.PileFoundation;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    console.log("PASS —", name, detail || "");
  } else {
    console.error("FAIL —", name, detail || "");
    failed += 1;
  }
}

function approx(a, b, tol) {
  return Math.abs(a - b) <= (tol ?? 1e-6);
}

if (!PF) {
  console.error("FAIL — PileFoundation missing");
  process.exit(1);
}

assert("namespace exists", typeof PF === "object");
assert("format.num 12.345 → 12.35", PF.format.num(12.345, 2) === "12.35" || PF.format.num(12.345, 2).includes("12.35"));
assert("format.okNg true", PF.format.okNg(true) === "OK");
assert("format.okNg false", PF.format.okNg(false) === "NG");
assert("format.num NaN", PF.format.num(NaN) === "—");

const project = PF.calc.project;

const valid = project.normalize({
  version: 1,
  meta: { projectName: "CIP-1" },
  ground: {
    groundWaterLevel_m: 2,
    groundType: "II",
    khL1: 0.2,
    khL2t1: 0.8,
    khL2t2: 1.6,
    layers: [
      { id: "L1", name: "埋土", thickness_m: 2, soilType: "sand", nValue: 5, gamma_kNm3: 16, gammaSat_kNm3: 18 },
      { id: "L2", name: "砂", thickness_m: 8, soilType: "sand", nValue: 15, gamma_kNm3: 17, gammaSat_kNm3: 19 },
      { id: "L3", name: "支持砂", thickness_m: 12, soilType: "sand", nValue: 30, gamma_kNm3: 18, gammaSat_kNm3: 20 },
    ],
  },
  pileSpec: {
    pileType: "cast_in_place_rc",
    method: "cast_in_place",
    bearingType: "end_bearing",
    diameter_m: 1.2,
    length_m: 18,
    E_kNm2: 2.5e7,
    fck_Nmm2: 24,
  },
  footing: { Lx_m: 8, Ly_m: 8, thickness_m: 2, depthGL_m: 2, embedment_m: 2, fck_Nmm2: 24, gamma_kNm3: 24.5 },
  arrangement: { rows: 3, cols: 3, spacingX_m: 3, spacingY_m: 3, inclination_deg: 0, omittedIds: [] },
  loadCases: [{ id: "P", name: "常時", type: "permanent", V_kN: 12000, Hx_kN: 800, Hy_kN: 0, Mx_kNm: 0, My_kNm: 2400 }],
  tableOverrides: {},
});

assert("normalize version", valid.version === 1);
assert("3 layers kept", valid.ground.layers.length === 3);
assert("allowed CIP method", project.isAllowedCombo("cast_in_place_rc", "cast_in_place"));
assert("reject PHC + cast_in_place", project.isAllowedCombo("phc", "cast_in_place") === false);

let threw = false;
try {
  project.normalize({
    version: 1,
    ground: { layers: [] },
    pileSpec: { pileType: "cast_in_place_rc", method: "cast_in_place", diameter_m: 1.2, length_m: 18 },
    footing: { depthGL_m: 2 },
    arrangement: { rows: 1, cols: 1, spacingX_m: 3, spacingY_m: 3 },
    loadCases: [{ id: "P", type: "permanent", V_kN: 1, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }],
  });
} catch (e) {
  threw = /層/.test(e.message);
}
assert("empty layers throw", threw);

threw = false;
try {
  project.normalize({
    version: 1,
    ground: { layers: [{ id: "L1", thickness_m: 5, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 20 }] },
    pileSpec: { pileType: "rotary_steel", method: "rotary", diameter_m: 0.8, length_m: 15 },
    footing: { depthGL_m: 2 },
    arrangement: { rows: 1, cols: 1, spacingX_m: 3, spacingY_m: 3 },
    loadCases: [{ id: "P", type: "permanent", V_kN: 1, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }],
  });
} catch (e) {
  threw = /羽根/.test(e.message);
}
assert("rotary without blade throws", threw);

threw = false;
try {
  project.normalize({
    version: 1,
    ground: { layers: [{ id: "L1", thickness_m: 5, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 20 }] },
    pileSpec: { pileType: "steel_pipe", method: "rotary", diameter_m: 0.8, length_m: 15 },
    footing: { depthGL_m: 2 },
    arrangement: { rows: 1, cols: 1, spacingX_m: 3, spacingY_m: 3 },
    loadCases: [{ id: "P", type: "permanent", V_kN: 1, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }],
  });
} catch (e) {
  threw = /羽根/.test(e.message);
}
assert("steel_pipe rotary without blade throws", threw);

threw = false;
try {
  project.normalize({ version: 99, ground: { layers: [{ thickness_m: 1, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 20 }] }, pileSpec: { pileType: "cast_in_place_rc", method: "cast_in_place", diameter_m: 1, length_m: 10 }, footing: { depthGL_m: 1 }, arrangement: { rows: 1, cols: 1, spacingX_m: 3, spacingY_m: 3 }, loadCases: [{ id: "P", type: "permanent", V_kN: 1, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }] });
} catch (e) {
  threw = /version/.test(e.message);
}
assert("unknown version throws", threw);

const T = PF.tables;
assert("CIP sand N30 qd", T.qd.lookup({ method: "cast_in_place", soilType: "sand", nValue: 30 }).qd === 3000);
assert("CIP sand N50 capped", T.qd.lookup({ method: "cast_in_place", soilType: "sand", nValue: 50 }).qd === 3000);
assert("driven N40", T.qd.lookup({ method: "driven_hammer", soilType: "sand", nValue: 40 }).qd === 12000);
assert("rotary 1.5 sand N40", T.qd.lookup({ method: "rotary", soilType: "sand", nValue: 40, rotaryBladeRatio: 1.5 }).qd === 4800);
assert("rotary 1.5 sand N60 cap", T.qd.lookup({ method: "rotary", soilType: "sand", nValue: 60, rotaryBladeRatio: 1.5 }).qd === 6000);
assert("inner milk sand N40", T.qd.lookup({ method: "inner_excavation", soilType: "sand", nValue: 40, innerExcavationTip: "cement_milk" }).qd === 6000);
assert("inner blow uses driven", T.qd.lookup({ method: "inner_excavation", soilType: "sand", nValue: 40, innerExcavationTip: "final_blow" }).qd === 12000);
assert("soil cement area flag", T.qd.lookup({ method: "soil_cement", soilType: "sand", nValue: 20 }).areaKind === "soil_cement_column");
assert("rotary area flag", T.qd.lookup({ method: "rotary", soilType: "sand", nValue: 20, rotaryBladeRatio: 1.5 }).areaKind === "blade");

assert("CIP sand fi N20", T.skinFriction.fi({ method: "cast_in_place", soilType: "sand", nValue: 20 }).fi === 100);
assert("CIP sand fi N50 cap", T.skinFriction.fi({ method: "cast_in_place", soilType: "sand", nValue: 50 }).fi === 200);
assert("CIP clay N20 cap 150", T.skinFriction.fi({ method: "cast_in_place", soilType: "clay", nValue: 20 }).fi === 150);
assert("CIP clay N=4 without c skipped", T.skinFriction.fi({ method: "cast_in_place", soilType: "clay", nValue: 4 }).skip === true);
assert("driven sand 2N", T.skinFriction.fi({ method: "driven_hammer", soilType: "sand", nValue: 20 }).fi === 40);

assert("push n permanent", T.safetyFactors.pushN("permanent") === 3);
assert("push n L1", T.safetyFactors.pushN("seismic_l1") === 2);
assert("push n L2 is null", T.safetyFactors.pushN("seismic_l2_t1") === null);
assert("pull n permanent", T.safetyFactors.pullN("permanent") === 3);
assert("pull n L1", T.safetyFactors.pullN("seismic_l1") === 1.5);
assert("gamma w default", T.materials.GAMMA_W === 10);
assert("gamma c default", T.materials.GAMMA_CONCRETE === 24.5);
assert("gamma steel", T.materials.GAMMA_STEEL === 78.5);

const S = PF.calc.soil;
const g = valid.ground;
const foot = valid.footing;
const spec = valid.pileSpec;
const built = S.buildLayers(g.layers);
assert("layer0 top", built[0].depthTop === 0 && built[0].depthBottom === 2);
assert("layer2 span", built[2].depthTop === 10 && built[2].depthBottom === 22);

const nTip = S.tipAverageN(built, foot.depthGL_m + spec.length_m, spec.diameter_m);
assert("tip N = 30", approx(nTip.nValue, 30, 1e-9), JSON.stringify(nTip));

const segs = S.skinSegments(built, foot.depthGL_m, spec.length_m, spec.diameter_m);
const totalL = segs.reduce(function (s, x) { return s + x.length_m; }, 0);
assert("skin length 16.8", approx(totalL, 16.8, 1e-9), String(totalL));
assert("no skin in 1D tip", segs.every(function (x) { return x.overlapBottom <= foot.depthGL_m + spec.length_m - spec.diameter_m + 1e-9; }));

const wp = S.effectivePileWeight({
  pileType: "cast_in_place_rc",
  area_m2: Math.PI * 0.6 * 0.6,
  length_m: 18,
  headDepth_m: 2,
  gwl_m: 2,
  gamma_kNm3: 24.5,
  gammaW: 10,
});
assert("Wp CIP submerged", approx(wp, (24.5 - 10) * Math.PI * 0.36 * 18, 1e-6));

const B = PF.calc.bearing;
const builtLayers = PF.calc.soil.buildLayers(valid.ground.layers);
const cip = B.calculate({
  spec: valid.pileSpec,
  footing: valid.footing,
  layers: builtLayers,
  loadType: "permanent",
  deByLayerId: {},
  gwl_m: 2,
});

const A = Math.PI * 0.6 * 0.6;
const U = Math.PI * 1.2;
const Qp = 3000 * A;
const Qs = U * (8 * 75 + 8.8 * 150);
const Ru = Qp + Qs;
const Wp = (24.5 - 10) * A * 18;
const Ra = Ru / 3 - Wp;
const Pta = Qs / 3 + Wp;

assert("CIP qd", approx(cip.qd, 3000, 1e-6));
assert("CIP Qp", approx(cip.qp, Qp, 0.01));
assert("CIP Qs", approx(cip.qs, Qs, 0.01));
assert("CIP Ru", approx(cip.ru, Ru, 0.01));
assert("CIP Wp", approx(cip.wp, Wp, 0.01));
assert("CIP Ra permanent", approx(cip.ra, Ra, 0.01));
assert("CIP Pta permanent", approx(cip.pta, Pta, 0.01));
assert("CIP Ra applicable", cip.raApplicable === true);
assert("CIP 1D note present", cip.flags.some(function (f) { return /1D/.test(f); }));
assert("CIP Kv a", approx(cip.aKv, 0.031 * 15 - 0.15, 1e-6));
assert("CIP Kv", approx(cip.kv, (0.031 * 15 - 0.15) * A * 2.5e7 / 18, 1));

const cipL2 = B.calculate({
  spec: valid.pileSpec,
  footing: valid.footing,
  layers: builtLayers,
  loadType: "seismic_l2_t1",
  deByLayerId: {},
  gwl_m: 2,
});
assert("L2 no Ra", cipL2.raApplicable === false && cipL2.ra === null);
assert("L2 no Pta", cipL2.ptaApplicable === false && cipL2.pta === null);

const fric = B.calculate({
  spec: Object.assign({}, valid.pileSpec, { bearingType: "friction" }),
  footing: valid.footing,
  layers: builtLayers,
  loadType: "permanent",
  deByLayerId: {},
  gwl_m: 2,
});
assert("friction Qp=0", approx(fric.qp, 0, 1e-9));

const rotSpec = {
  pileType: "rotary_steel",
  method: "rotary",
  bearingType: "end_bearing",
  diameter_m: 0.8,
  length_m: 15,
  rotaryBladeRatio: 1.5,
  wallThickness_mm: 12,
  corrosionAllowance_mm: 1,
  E_kNm2: 2.0e8,
};
const rotLayers = PF.calc.soil.buildLayers([
  { id: "S", name: "砂", thickness_m: 30, soilType: "sand", nValue: 40, gamma_kNm3: 18, gammaSat_kNm3: 20 },
]);
const rot = PF.calc.bearing.calculate({
  spec: rotSpec,
  footing: { depthGL_m: 2 },
  layers: rotLayers,
  loadType: "permanent",
  deByLayerId: {},
  gwl_m: 2,
});
const Aw = Math.PI / 4 * Math.pow(1.5 * 0.8, 2);
assert("rotary Aw", approx(rot.ap, Aw, 1e-6));
assert("rotary qd 120N cap check", approx(rot.qd, 120 * 40, 1e-6));
assert("rotary areaKind blade", rot.areaKind === "blade");

const tEff = (12 - 1) / 1000;
const steelA = Math.PI / 4 * (0.8 * 0.8 - Math.pow(0.8 - 2 * tEff, 2));
assert("rotary uses steel area for Wp", rot.steelArea_m2 !== undefined && approx(rot.steelArea_m2, steelA, 1e-8));

const drivenQd = PF.tables.qd.lookup({ method: "driven_hammer", soilType: "sand", nValue: 40 }).qd;
const blowQd = PF.tables.qd.lookup({ method: "inner_excavation", soilType: "sand", nValue: 40, innerExcavationTip: "final_blow" }).qd;
assert("inner blow qd equals driven", blowQd === drivenQd);

const preQd = PF.tables.qd.lookup({ method: "pre_boring", soilType: "sand", nValue: 20 }).qd;
assert("PHC preboring sand N20", preQd === 3000);

const pipeRot = PF.calc.soil.tipArea({
  pileType: "steel_pipe",
  method: "rotary",
  diameter_m: 0.8,
  rotaryBladeRatio: 1.5,
});
assert("steel_pipe rotary uses Aw", approx(pipeRot, Aw, 1e-6));

const LiqT = PF.tables.liquefaction;
assert("deFromFL >1", LiqT.deFromFL(1.01) === 1);
assert("deFromFL 1.0", LiqT.deFromFL(1.0) === 2 / 3);
assert("deFromFL mid", LiqT.deFromFL(0.8) === 2 / 3);
assert("deFromFL 0.6", LiqT.deFromFL(0.6) === 1 / 3);

const liq = PF.calc.liquefaction.evaluate({
  layers: PF.calc.soil.buildLayers([{ id: "S", name: "砂", thickness_m: 10, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 19, liquefiable: true, fc_pct: 10, d50_mm: 0.3 }]),
  gwl_m: 0,
  kh: 0.2,
  loadType: "seismic_l1",
});
assert("liq has FL", Number.isFinite(liq[0].FL));
assert("de is 1, 2/3 or 1/3", [1, 2 / 3, 1 / 3].indexOf(liq[0].de) !== -1);

const skip = PF.calc.liquefaction.evaluate({
  layers: PF.calc.soil.buildLayers([{ id: "S", name: "砂", thickness_m: 10, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 19, liquefiable: true }]),
  gwl_m: 0,
  kh: 0.2,
  loadType: "seismic_l1",
});
assert("missing Fc skipped", skip[0].status === "skipped" && skip[0].de === 1);

const sigmaV = 19 * 5;
const sigmaVp = (19 - 10) * 5;
const n1 = 170 * 10 / (sigmaVp + 70);
assert("N1 formula", approx(n1, 170 * 10 / 115, 1e-9));
assert("Fc<=10 Na=N1", approx(liq[0].Na, n1, 1e-6));
assert("Fc<=10 kind", liq[0].naKind === "fc");
const rd = 1 - 0.015 * 5;
const Lval = rd * 0.2 * sigmaV / sigmaVp;
const RL = 0.0882 * Math.sqrt(n1 / 1.7) + 1.6e-6 * Math.pow(n1 - 14, 4.5);
assert("rd 5m", approx(liq[0].rd, rd, 1e-9));
assert("FL with Na", approx(liq[0].FL, RL / Lval, 1e-6), String(liq[0].FL));

const na20 = PF.tables.liquefaction.correctN({ nValue: 10, sigmaVp: 45, fc_pct: 20, d50_mm: 0.3 });
assert("Fc20 c1", approx(na20.c1, 60 / 50, 1e-9));
assert("Fc20 c2", approx(na20.c2, 10 / 18, 1e-9));
assert("Fc20 Na", approx(na20.Na, (60 / 50) * n1 + 10 / 18, 1e-6));

const naG = PF.tables.liquefaction.correctN({ nValue: 10, sigmaVp: 45, fc_pct: 5, d50_mm: 5 });
const gFac = 1 - 0.36 * Math.log(5 / 2) / Math.LN10;
assert("gravel Na", approx(naG.Na, gFac * n1, 1e-6) && naG.kind === "d50");

assert("cw L1 is 1", PF.tables.liquefaction.cw(0.3, "seismic_l1") === 1);
assert("cw TypeII mid", approx(PF.tables.liquefaction.cw(0.2, "seismic_l2_t2"), 3.3 * 0.2 + 0.67, 1e-9));

assert("khAlpha n_value permanent", T.khAlpha.alpha("n_value", "permanent") === 1);
assert("khAlpha n_value seismic", T.khAlpha.alpha("n_value", "seismic_l1") === 2);
assert("khAlpha borehole seismic", T.khAlpha.alpha("borehole", "seismic_l2_t1") === 8);
assert("khAlpha temperature uses permanent", T.khAlpha.alpha("n_value", "temperature") === 1);

const nHead = S.weightedN(built, 0, 4);
assert("weightedN 0–4m", approx(nHead, 10, 1e-9), String(nHead));

const E0 = 2800 * 15;
const kH0 = (1 / 0.3) * 1 * E0;
const I = Math.PI * Math.pow(1.2, 4) / 64;
const EI = 2.5e7 * I;
const spr = PF.calc.springs.calculate({
  D: 1.2,
  E: 2.5e7,
  I: I,
  nValue: 15,
  loadType: "permanent",
  e0Method: "n_value",
});
assert("BH = sqrt(D/β)", approx(spr.BH, Math.sqrt(1.2 / spr.beta), 1e-6));
assert("kH uses BH", approx(spr.kH, kH0 * Math.pow(spr.BH / 0.3, -0.75), 1e-3));
assert("beta from kH", approx(spr.beta, Math.pow((spr.kH * 1.2) / (4 * EI), 0.25), 1e-6));
assert("K1 rigid", approx(spr.K1, 4 * EI * Math.pow(spr.beta, 3), 1e-3));
assert("K2 rigid", approx(spr.K2, 2 * EI * Math.pow(spr.beta, 2), 1e-3));
assert("K4 rigid", approx(spr.K4, 2 * EI * spr.beta, 1e-3));

const hinge = PF.calc.springs.calculate({
  D: 1.2, E: 2.5e7, I: I, nValue: 15, loadType: "permanent", e0Method: "n_value", headJoint: "hinge",
});
assert("hinge K4=0", hinge.K4 === 0 && hinge.K2 === 0);
assert("hinge K1", approx(hinge.K1, 2 * EI * Math.pow(spr.beta, 3), 1e-3));

const nodes1 = PF.calc.arrangement.nodes(1, 1, 3, 3, []);
assert("1 pile at origin", nodes1.length === 1 && nodes1[0].x === 0 && nodes1[0].y === 0);

const grid = PF.calc.arrangement.nodes(3, 3, 3, 3, []);
assert("3x3 count", grid.length === 9);
assert("3x3 corner", grid.some(function (n) { return n.id === "r0c0" && n.x === -3 && n.y === -3; }));
const hole = PF.calc.arrangement.nodes(3, 3, 3, 3, ["r1c1"]);
assert("omit center", hole.length === 8 && hole.every(function (n) { return n.id !== "r1c1"; }));

const kv = 1e6;
const one = PF.calc.displacement.solveCase({
  nodes: nodes1,
  kv: kv,
  springs: spr,
  V: 3000,
  H: 400,
  M: 200,
});
assert("1pile P=V", approx(one.piles[0].P, 3000, 1e-4));
assert("1pile H=H", approx(one.piles[0].H, 400, 1e-3));

const twoNodes = [
  { id: "a", x: -1.5, y: 0 },
  { id: "b", x: 1.5, y: 0 },
];
const twoV = PF.calc.displacement.solveCase({ nodes: twoNodes, kv: kv, springs: spr, V: 4000, H: 0, M: 0 });
assert("2pile split V", approx(twoV.piles[0].P, 2000, 0.1) && approx(twoV.piles[1].P, 2000, 0.1));
assert("2pile no rot", approx(twoV.rotation, 0, 1e-8));

const twoM = PF.calc.displacement.solveCase({ nodes: twoNodes, kv: kv, springs: spr, V: 0, H: 0, M: 3000 });
assert("2pile couple", approx(twoM.piles[0].P + twoM.piles[1].P, 0, 0.1));
// K4 carries part of M, so Σ(P x + Mpile) = M, not Σ P x alone.
assert("2pile Mx", approx(
  twoM.piles[0].P * twoM.piles[0].x + twoM.piles[0].M +
  twoM.piles[1].P * twoM.piles[1].x + twoM.piles[1].M,
  3000,
  1
));

const ident = PF.calc.displacement.solve3(
  [[2, 0, 0], [0, 3, 0], [0, 0, 4]],
  [6, 12, 20]
);
assert("solve3 diagonal", approx(ident[0], 3, 1e-12) && approx(ident[1], 4, 1e-12) && approx(ident[2], 5, 1e-12));

let singular = false;
try {
  PF.calc.displacement.solve3([[1, 2, 3], [2, 4, 6], [1, 1, 1]], [1, 2, 3]);
} catch (e) {
  singular = true;
}
assert("solve3 singular throws", singular);

const tilted3 = PF.calc.displacement.solveCase({
  nodes: nodes1,
  kv: kv,
  springs: spr,
  V: 3000,
  H: 0,
  M: 0,
  inclination_deg: 10,
});
assert("3x3 inclination still flagged", Array.isArray(tilted3.flags) && tilted3.flags.indexOf("斜杭は鉛直として処理（傾斜は未対応）") !== -1);

const gInc = PF.calc.displacement.solveGroup({
  nodes: nodes1,
  kv: kv,
  springs: spr,
  V: 3000,
  Hx: 0,
  Hy: 0,
  Mx: 0,
  My: 0,
  inclination_deg: 30,
  azim_deg: 0,
});
const c30 = Math.cos((30 * Math.PI) / 180);
assert("6dof incline P = V cosθ", approx(gInc.piles[0].P, 3000 * c30, 1e-3), String(gInc.piles[0].P));
assert("6dof incline ΣFz = V", approx(gInc.piles[0].Fz, 3000, 1e-3), String(gInc.piles[0].Fz));
assert("6dof incline ΣFx = 0", approx(gInc.piles[0].Hx, 0, 1e-3), String(gInc.piles[0].Hx));
assert(
  "6dof incline not untreated",
  !(gInc.flags || []).some(function (f) { return String(f).indexOf("未対応") !== -1; })
);

const gVert0 = PF.calc.displacement.solveGroup({
  nodes: twoNodes,
  kv: kv,
  springs: spr,
  V: 4000,
  Hx: 0,
  Hy: 0,
  Mx: 0,
  My: 0,
});
const gInc0 = PF.calc.displacement.solveGroup({
  nodes: twoNodes,
  kv: kv,
  springs: spr,
  V: 4000,
  Hx: 0,
  Hy: 0,
  Mx: 0,
  My: 0,
  inclination_deg: 0,
});
assert("θ=0 matches vertical P0", approx(gInc0.piles[0].P, gVert0.piles[0].P, 1e-8));
assert("θ=0 matches vertical uz", approx(gInc0.uz, gVert0.uz, 1e-10));

const gKv2 = PF.calc.displacement.solveGroup({
  nodes: [{ id: "a", x: 0, y: 0, kv: kv * 2 }],
  kv: kv,
  springs: spr,
  V: 3000,
  Hx: 400,
  Hy: 0,
  Mx: 0,
  My: 0,
});
assert("per-pile kv still P=V", approx(gKv2.piles[0].P, 3000, 1e-4));
assert("per-pile kv halves uz", approx(gKv2.uz, 3000 / (kv * 2), 1e-8), String(gKv2.uz));

const g1 = PF.calc.displacement.solveGroup({
  nodes: nodes1,
  kv: kv,
  springs: spr,
  V: 3000,
  Hx: 400,
  Hy: 0,
  Mx: 0,
  My: 200,
});
assert("6dof 1pile P=V", approx(g1.piles[0].P, 3000, 1e-4));
assert("6dof 1pile Hx", approx(g1.piles[0].Hx, 400, 1e-3));
assert("6dof 1pile matches 3x3 ux", approx(g1.ux, one.dh, 1e-6));
assert("6dof 1pile rz pinned", approx(g1.rz, 0, 1e-9));

const g2 = PF.calc.displacement.solveGroup({
  nodes: twoNodes,
  kv: kv,
  springs: spr,
  V: 0,
  Hx: 0,
  Hy: 0,
  Mx: 0,
  My: 3000,
});
assert("6dof couple ΣP", approx(g2.piles[0].P + g2.piles[1].P, 0, 0.1));
assert(
  "6dof My eq",
  approx(
    g2.piles[0].P * g2.piles[0].x + g2.piles[0].My +
      g2.piles[1].P * g2.piles[1].x + g2.piles[1].My,
    3000,
    1
  )
);

const sq = [
  { id: "a", x: -1, y: -1 },
  { id: "b", x: 1, y: -1 },
  { id: "c", x: -1, y: 1 },
  { id: "d", x: 1, y: 1 },
];
const both = PF.calc.displacement.solveGroup({
  nodes: sq,
  kv: kv,
  springs: spr,
  V: 4000,
  Hx: 0,
  Hy: 0,
  Mx: 800,
  My: 800,
});
const pD = both.piles.filter(function (p) { return p.id === "d"; })[0];
const pA = both.piles.filter(function (p) { return p.id === "a"; })[0];
assert("6dof biaxial Pmax at +x+y", pD.P > pA.P + 1);
assert("6dof ΣP = V", approx(both.piles.reduce(function (s, p) { return s + p.P; }, 0), 4000, 0.2));

const H = 400;
const Mhead = 200;
const ch = PF.calc.chang.profile({
  H: H,
  M: Mhead,
  beta: spr.beta,
  EI: EI,
  kH: spr.kH,
  D: 1.2,
  length: 18,
  dz: 0.5,
  K1: spr.K1,
  K2: spr.K2,
  K4: spr.K4,
});
const ySpring = (spr.K4 * H - spr.K2 * Mhead) / (spr.K1 * spr.K4 - spr.K2 * spr.K2);
assert("chang y0 matches spring", approx(ch.y0, ySpring, 1e-8));
assert("chang y(0)", approx(ch.points[0].y, ch.y0, 1e-8));
assert("chang has depth points", ch.points.length > 10);
assert("chang last z", approx(ch.points[ch.points.length - 1].z, 18, 1e-9));
assert("chang M(0) matches head M", approx(ch.points[0].M, Mhead, 0.05 * Math.abs(Mhead)));
assert("chang S(0) matches head H", approx(ch.points[0].S, H, 0.05 * Math.abs(H)));

const chNoK = PF.calc.chang.profile({
  H: H,
  M: Mhead,
  beta: spr.beta,
  EI: EI,
  kH: spr.kH,
  D: 1.2,
  length: 18,
});
assert("chang y0 without K uses rigid formula", approx(chNoK.y0, (H - spr.beta * Mhead) / (2 * EI * Math.pow(spr.beta, 3)), 1e-8));

const chHinge = PF.calc.chang.profile({
  H: H,
  M: 0,
  beta: hinge.beta,
  EI: EI,
  kH: hinge.kH,
  D: 1.2,
  length: 18,
  K1: hinge.K1,
  K2: hinge.K2,
  K4: hinge.K4,
});
assert("chang hinge y0 = H/K1", approx(chHinge.y0, H / hinge.K1, 1e-8));
assert("chang hinge M(0) ~ 0", approx(chHinge.points[0].M, 0, 1e-6 * Math.abs(H) + 1e-9));

const sec = PF.calc.section.check({
  spec: valid.pileSpec,
  loadType: "permanent",
  P_kN: 2000,
  M_kNm: 400,
  H_kN: 150,
});
assert("CIP section has sigma_c", Number.isFinite(sec.sigma_c));
assert("L1 applicable", sec.checkApplicable === true);
assert("CIP not approx", sec.approximate === false);

const secL2 = PF.calc.section.check({ spec: valid.pileSpec, loadType: "seismic_l2_t1", P_kN: 2000, M_kNm: 800, H_kN: 300 });
assert("L2 section not judged", secL2.checkApplicable === false);
assert("L2 still has sigma_c", Number.isFinite(secL2.sigma_c));
assert("L2 ok fields null", secL2.ok_c === null && secL2.ok_s === null && secL2.ok_tau === null);

const steelSec = PF.calc.section.check({
  spec: { pileType: "steel_pipe", diameter_m: 0.8, wallThickness_mm: 12, corrosionAllowance_mm: 1 },
  loadType: "permanent",
  P_kN: 1500,
  M_kNm: 200,
  H_kN: 100,
});
assert("steel sigma finite", Number.isFinite(steelSec.sigma_c) || Number.isFinite(steelSec.sigma));

const ph = PF.calc.pileHead.check({
  spec: Object.assign({}, valid.pileSpec, { headJoint: "rigid" }),
  footing: valid.footing,
  P_kN: 2000,
  H_kN: 150,
  M_kNm: 400,
});
assert("rigid head not skipped", ph.skipped === false);
assert("punch finite", Number.isFinite(ph.tau_p));
assert("bearing finite", Number.isFinite(ph.sigma_b));

const phHinge = PF.calc.pileHead.check({
  spec: Object.assign({}, valid.pileSpec, { headJoint: "hinge" }),
  footing: valid.footing,
  P_kN: 2000, H_kN: 150, M_kNm: 400,
});
assert("hinge skipped", phHinge.skipped === true && /ヒンジ/.test(phHinge.reason));

const out = PF.calc.design.run({
  version: 1,
  meta: { projectName: "CIP-1" },
  ground: valid.ground,
  pileSpec: valid.pileSpec,
  footing: valid.footing,
  arrangement: valid.arrangement,
  loadCases: valid.loadCases.concat([{
    id: "E", name: "L2", type: "seismic_l2_t1",
    V_kN: 12000, Hx_kN: 2000, Hy_kN: 0, Mx_kNm: 0, My_kNm: 4000
  }]),
});
assert("design cases", out.cases.length === 2);
assert("design has Ra on permanent", out.cases[0].bearing.raApplicable === true);
assert("design L2 no Ra", out.cases[1].bearing.raApplicable === false);
assert("design piles 9", out.nodes.length === 9);
assert("spacing 3/1.2 ok", out.spacing.ok === true);
assert("design 6dof", out.cases[0].group && out.cases[0].group.dof === 6);
const listed = PF.calc.summary.listing(out);
assert("listing rows", listed.rows && listed.rows.length === out.cases.length);
assert("listing has Pmax", Number.isFinite(listed.rows[0].Pmax));
assert("listing has df", Number.isFinite(listed.rows[0].df_mm));

const tight = PF.calc.spacing.check({ spacingX_m: 2, spacingY_m: 2, diameter_m: 1.2 });
assert("spacing 2.5D warn", tight.ok === false);

threw = false;
try { PF.calc.design.run({ version: 1, ground: { layers: [] }, pileSpec: valid.pileSpec, footing: valid.footing, arrangement: valid.arrangement, loadCases: valid.loadCases }); }
catch (e) { threw = true; }
assert("design empty layers throws", threw);

const cmp = PF.calc.compare.run(valid);
assert("compare 3 rows", cmp.rows && cmp.rows.length === 3);
assert("compare has CIP ra", Number.isFinite(cmp.rows[0].raPermanent));

const b0 = PF.presets.builtin[0];
const data0 = b0.data || b0;
const run0 = PF.calc.design.run(data0);
const perm = run0.cases.find(function (c) { return c.loadCase.type === "permanent"; }) || run0.cases[0];
assert("preset0 has Ra", Number.isFinite(perm.bearing.ra));

let verThrow = false;
try { PF.presets.parse(JSON.stringify({ version: 99 })); } catch (e) { verThrow = /version/.test(e.message); }
assert("preset unknown version throws", verThrow);

assert("override push n default", PF.tables.safetyFactors.pushN("permanent") === 3);
assert("override push n=4", PF.tables.safetyFactors.pushN("permanent", { pushLong: 4 }) === 4);
assert("override pull L1", PF.tables.safetyFactors.pullN("seismic_l1", { pullShort: 2 }) === 2);

const overIn = JSON.parse(JSON.stringify(valid));
overIn.tableOverrides = { safetyFactors: { pushLong: 4 } };
const overOut = PF.calc.design.run(overIn);
const overPerm = overOut.cases.find(function (c) { return c.loadCase.type === "permanent"; }) || overOut.cases[0];
assert(
  "override n=4 Ra",
  approx(overPerm.bearing.ra, overPerm.bearing.ru / 4 - overPerm.bearing.wp, 0.01),
  String(overPerm.bearing.ra)
);

const qdOver = PF.tables.qd.lookup({
  method: "cast_in_place",
  soilType: "sand",
  nValue: 30,
  overrides: { cip: { sand: { mul: 50, cap: 3000 } } },
});
assert("override CIP qd 50N", qdOver.qd === 1500);

const fiOver = PF.tables.skinFriction.fi({
  method: "cast_in_place",
  soilType: "sand",
  nValue: 20,
  overrides: { cip: { sandMul: 4, sandCap: 200 } },
});
assert("override CIP fi 4N", fiOver.fi === 80);

assert("khAlpha override seismic", PF.tables.khAlpha.alpha("n_value", "seismic_l1", { n_value: { seismic: 3 } }) === 3);

assert("no NSF by default", !cip.nsfApplied && approx(cip.pn, 0, 1e-9));

const nsfSpec = Object.assign({}, valid.pileSpec);
const nsfLayers = PF.calc.soil.buildLayers(
  valid.ground.layers.map(function (layer) {
    return Object.assign({}, layer, { consolidating: layer.id === "L2" });
  })
);
const nsfCap = PF.calc.bearing.calculate({
  spec: nsfSpec,
  footing: valid.footing,
  layers: nsfLayers,
  loadType: "permanent",
  deByLayerId: {},
  gwl_m: 2,
});
const pnExpect = Math.PI * 1.2 * 8 * 75;
assert("NSF applied", nsfCap.nsfApplied === true);
assert("NSF Pn", approx(nsfCap.pn, pnExpect, 0.01), String(nsfCap.pn));
assert("NSF does not change Ru", approx(nsfCap.ru, cip.ru, 0.01));
assert("NSF neutral 10m", approx(nsfCap.nsfNeutral_m, 10, 1e-9));

const layOk = PF.calc.spacing.layout({
  layers: builtLayers,
  headDepth_m: 2,
  length_m: 18,
  diameter_m: 1.2,
  footing: valid.footing,
  nodes: PF.calc.arrangement.nodes(3, 3, 3, 3, []),
});
assert("embedment CIP-1 ok", layOk.embedment.ok === true && approx(layOk.embedment.into_m, 10, 1e-9));
assert("edge CIP-1 8m NG", layOk.edge.ok === false && approx(layOk.edge.minClear_m, 1, 1e-9));

const shortEmb = PF.calc.spacing.embedment({
  layers: builtLayers,
  headDepth_m: 2,
  length_m: 9,
  diameter_m: 1.2,
});
assert("embedment short NG", shortEmb.ok === false && approx(shortEmb.into_m, 1, 1e-9));

const wideEdge = PF.calc.spacing.edge({
  footing: { Lx_m: 12, Ly_m: 12 },
  diameter_m: 1.2,
  nodes: PF.calc.arrangement.nodes(3, 3, 3, 3, []),
});
assert("edge 12m OK", wideEdge.ok === true && approx(wideEdge.minClear_m, 3, 1e-9));

const sum0 = PF.calc.summary.evaluate(out);
assert("summary L2 bearing null", sum0.cases[1].bearing == null);
assert("summary CIP-1 edge NG", sum0.layout.edge === false);
assert("summary overall NG", sum0.ok === false);
assert("summary permanent has bearing", sum0.cases[0].bearing === true || sum0.cases[0].bearing === false);

const td = PF.calc.trial.diameters(valid);
assert("trial D has rows", td.rows.length >= 5);
const d12 = td.rows.filter(function (r) { return approx(r.diameter_m, 1.2, 1e-9); })[0];
assert("trial D=1.2 push ok", d12 && d12.pushOk === true);
assert("trial D recommends something", td.recommended && td.recommended.pushOk === true);

const tn = PF.calc.trial.counts(valid);
assert("trial N has 3x3", tn.rows.some(function (r) { return r.rows === 3 && r.cols === 3; }));
assert("trial N 3x3 push ok", tn.rows.some(function (r) { return r.rows === 3 && r.cols === 3 && r.pushOk === true; }));

assert("Kv CIP FORUM8 a", approx(PF.tables.kvCoeff.a("cast_in_place_rc", 25, 1.2), 0.031 * (25 / 1.2) - 0.15, 1e-6));
assert("out has disp", out.cases[0].displacement && Number.isFinite(out.cases[0].displacement.dh_mm));
assert("CIP-1 disp allow 15", out.cases[0].displacement.allow_mm === 15);

const kui1 = (PF.presets.builtin || []).filter(function (p) { return p.id === "forum8-kui1"; })[0];
assert("kui1 preset exists", kui1 && kui1.data);
const kui1run = PF.calc.design.run(kui1.data);
const kui1perm = kui1run.cases.filter(function (c) { return c.loadCase.type === "permanent"; })[0];
assert("kui1 Ra finite", kui1perm && Number.isFinite(kui1perm.bearing.ra));
assert("kui1 12 piles", kui1run.nodes.length === 12);
assert("kui1 disp checked", kui1perm.displacement && kui1perm.displacement.allow_mm === 15);
assert("kui1 beta ~0.15", kui1perm.springs && approx(kui1perm.springs.beta, 0.1496, 0.01), String(kui1perm.springs && kui1perm.springs.beta));
assert("kui1 layer kH", kui1perm.springs && kui1perm.springs.layers && kui1perm.springs.layers[0] && approx(kui1perm.springs.layers[0].kH, 3466, 80), String(kui1perm.springs.layers[0] && kui1perm.springs.layers[0].kH));

const kui2 = (PF.presets.builtin || []).filter(function (p) { return p.id === "forum8-kui2"; })[0];
assert("kui2 preset exists", kui2 && kui2.data);
const kui2run = PF.calc.design.run(kui2.data);
assert("kui2 20 piles", kui2run.nodes.length === 20);
assert("kui2 PHC milk", kui2run.project.pileSpec.pileType === "phc" && kui2run.project.pileSpec.innerExcavationTip === "cement_milk");
const kui2perm = kui2run.cases.filter(function (c) { return c.loadCase.type === "permanent"; })[0];
assert("kui2 Ra finite", kui2perm && Number.isFinite(kui2perm.bearing.ra));
assert("kui2 head above GL", kui2run.project.footing.depthGL_m < 0);

const skin0 = PF.calc.soil.skinSegments(builtLayers, 2, 18, 1.2, 0);
const skin60 = PF.calc.soil.skinSegments(builtLayers, 2, 18, 1.2, 60);
const along0 = skin0.reduce(function (s, x) { return s + x.length_m; }, 0);
const along60 = skin60.reduce(function (s, x) { return s + x.length_m; }, 0);
const l2_0 = skin0.filter(function (s) { return s.layerId === "L2"; })[0];
const l2_60 = skin60.filter(function (s) { return s.layerId === "L2"; })[0];
assert("skin along θ=0 is L-D", approx(along0, 16.8, 1e-9), String(along0));
assert("skin along θ=60 is L-D", approx(along60, 16.8, 1e-9), String(along60));
assert("skin L2 θ=0 vertical 8m", l2_0 && approx(l2_0.length_m, 8, 1e-9));
assert("skin L2 θ=60 along 16m", l2_60 && approx(l2_60.length_m, 16, 1e-9), String(l2_60 && l2_60.length_m));

const bInc = PF.calc.bearing.calculate({
  spec: valid.pileSpec,
  footing: valid.footing,
  layers: builtLayers,
  loadType: "permanent",
  deByLayerId: {},
  gwl_m: 2,
  inclination_deg: 60,
});
assert("inclined tip shallower", approx(bInc.tipDepth_m, 2 + 18 * 0.5, 1e-9), String(bInc.tipDepth_m));
assert("inclined θ=0 kv same as cip", approx(
  PF.calc.bearing.calculate({
    spec: valid.pileSpec,
    footing: valid.footing,
    layers: builtLayers,
    loadType: "permanent",
    deByLayerId: {},
    gwl_m: 2,
    inclination_deg: 0,
  }).kv,
  cip.kv,
  1e-9
));

const ovProj = JSON.parse(JSON.stringify(valid));
ovProj.arrangement.rows = 1;
ovProj.arrangement.cols = 2;
ovProj.arrangement.spacingX_m = 4;
ovProj.arrangement.spacingY_m = 4;
ovProj.arrangement.specOverrides = { r0c1: { length_m: 12 } };
ovProj.loadCases = [{ id: "P", name: "常時", type: "permanent", V_kN: 4000, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }];
const ovNorm = project.normalize(ovProj);
assert("specOverride length kept", ovNorm.arrangement.specOverrides.r0c1.length_m === 12);
const ovRun = PF.calc.design.run(ovProj);
const ovLong = ovRun.cases[0].piles.filter(function (p) { return p.id === "r0c0"; })[0];
const ovShort = ovRun.cases[0].piles.filter(function (p) { return p.id === "r0c1"; })[0];
assert("override short length", ovShort && approx(ovShort.length_m, 12, 1e-9));
assert("default length kept", ovLong && approx(ovLong.length_m, 18, 1e-9));
const Ap = Math.PI / 4 * 1.2 * 1.2;
const E = 2.5e7;
const a18 = PF.tables.kvCoeff.a("cast_in_place_rc", 18, 1.2);
const a12 = PF.tables.kvCoeff.a("cast_in_place_rc", 12, 1.2);
assert("long pile Kv from L=18", approx(ovLong.kv, a18 * Ap * E / 18, 1e-6));
assert("short pile Kv from L=12", approx(ovShort.kv, a12 * Ap * E / 12, 1e-6), String(ovShort.kv));
assert("Kv differs by length", Math.abs(ovShort.kv - ovLong.kv) > 1);
assert("override ΣP = V", approx(ovLong.P + ovShort.P, 4000, 0.2));

const batProj = JSON.parse(JSON.stringify(valid));
batProj.arrangement.rows = 1;
batProj.arrangement.cols = 2;
batProj.arrangement.spacingX_m = 4;
batProj.arrangement.spacingY_m = 4;
batProj.arrangement.inclination_deg = 10;
batProj.arrangement.inclination_dir = "outward-x";
batProj.loadCases = [{ id: "P", name: "常時", type: "permanent", V_kN: 4000, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }];
const batRun = PF.calc.design.run(batProj);
const batL = batRun.cases[0].piles.filter(function (p) { return p.id === "r0c0"; })[0];
const batR = batRun.cases[0].piles.filter(function (p) { return p.id === "r0c1"; })[0];
assert("outward -X azim", batL && approx(batL.azim_deg, 180, 1e-9), String(batL && batL.azim_deg));
assert("outward +X azim", batR && approx(batR.azim_deg, 0, 1e-9));
assert("outward both 10°", approx(batL.inclination_deg, 10, 1e-9) && approx(batR.inclination_deg, 10, 1e-9));
assert("outward ΣFz = V", approx(batL.Fz + batR.Fz, 4000, 0.2), String(batL.Fz + batR.Fz));
assert(
  "design incline not untreated",
  !(batRun.cases[0].flags || []).some(function (f) { return String(f).indexOf("未対応") !== -1; })
);

const inst = PF.calc.arrangement.instance(
  { id: "r0c0", x: -2, y: 0 },
  { length_m: 18, diameter_m: 1.2 },
  { inclination_deg: 8, inclination_dir: "outward-x", specOverrides: { r0c0: { diameter_m: 1.0 } } }
);
assert("instance D override", approx(inst.diameter_m, 1.0, 1e-12));
assert("instance L default", approx(inst.length_m, 18, 1e-12));
assert("instance outward azim", approx(inst.azim_deg, 180, 1e-12));

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("All checks passed");
