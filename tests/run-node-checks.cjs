const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const files = [
  "js/namespace.js",
  "js/format.js",
  "js/calc/project.js",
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
  project.normalize({ version: 99, ground: { layers: [{ thickness_m: 1, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 20 }] }, pileSpec: { pileType: "cast_in_place_rc", method: "cast_in_place", diameter_m: 1, length_m: 10 }, footing: { depthGL_m: 1 }, arrangement: { rows: 1, cols: 1, spacingX_m: 3, spacingY_m: 3 }, loadCases: [{ id: "P", type: "permanent", V_kN: 1, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 }] });
} catch (e) {
  threw = /version/.test(e.message);
}
assert("unknown version throws", threw);

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("All checks passed");
