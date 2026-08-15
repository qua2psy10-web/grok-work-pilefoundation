# 杭基礎設計補助ツール Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** H24 道路橋示方書を参照した杭基礎の設計補助 Web アプリを、静的 HTML+CSS+JS で `pile-foundation/` に新造する。

**Architecture:** `window.PileFoundation` 名前空間。参考表・計算・描画・UI をファイル分割し、`calc/design.js` が荷重ケースごとに液状化→支持力→バネ→変位法→Chang→断面→杭頭を実行する。Node の `vm` とブラウザの両方で計算コアを読む。pilesoft のコードはコピーしない。

**Tech Stack:** Vanilla HTML/CSS/JS、Canvas、`file://`、Node 検算（`tests/run-node-checks.cjs`）。ビルドなし。

**Spec:** `docs/superpowers/specs/2026-08-15-pile-foundation-design.md`

**作業ディレクトリ:** `/Users/qitengyiming/Documents/Grok/work/pile-foundation/`

---

## ファイル分担

| ファイル | 責務 |
|----------|------|
| `js/namespace.js` | `window.PileFoundation` 初期化 |
| `js/format.js` | 数値・OK/NG |
| `js/tables/*.js` | H24 初期表。`tableOverrides` で上書き |
| `js/calc/project.js` | 正規化・入力検証 |
| `js/calc/soil.js` | 層境界、先端 N、交差層、1D 控除、有効重量 |
| `js/calc/liquefaction.js` | FL、De |
| `js/calc/bearing.js` | qd, Qs, Ru, Ra, Pta, Kv |
| `js/calc/springs.js` | kH, β, K1–K4 |
| `js/calc/displacement.js` | 平面内 3×3（δv, δh, α）、各杭 P/H/M |
| `js/calc/chang.js` | 深度 M, S, y, p |
| `js/calc/section.js` | 杭種応力度 |
| `js/calc/pileHead.js` | 押抜き・支圧・仮想 RC |
| `js/calc/spacing.js` | 2.5D 警告 |
| `js/calc/compare.js` | 杭種シナリオ比較 |
| `js/calc/design.js` | オーケストレーション |
| `js/draw/*.js` | 柱状図・配置・断面力 |
| `js/presets.js` | 組み込み・localStorage・JSON |
| `js/report.js` | 計算書 HTML |
| `js/app.js` | タブ・入力・再計算 |
| `index.html` / `css/styles.css` | 画面 |
| `tests/run-node-checks.cjs` | 必須検算 |

**平面内 3×3 の解釈:** 仕様 7.5 の「鉛直独立」は X–Y ねじりを入れない意味とする。同一平面では標準の δv・δh・α を同時に解く。

**単位:** 長さ m（配筋・肉厚は mm）、力 kN、応力度の断面照査は N/mm²、qd/fi は kN/m²。水の単位体積重量の既定は 10 kN/m³。

**代表検算ケース CIP-1（全タスクで同じ数字）:**

- 土層: 0–2m 埋土 砂 N=5 γ=16/18、2–10m 砂 N=15 γ=17/19、10–22m 砂 N=30 γ=18/20
- GWL=2.0m、杭頭 GL-2.0m、場所打ち D=1.2m L=18m、先端 GL-20m
- 先端 N（上下 1D）=30、qd=3000、A=π×0.6²、U=π×1.2
- 周面は杭頭〜先端上 1D（2.0〜18.8m）: 砂 N15 を 8.0m（fi=75）、砂 N30 を 8.8m（fi=150）
- Ru/3 − Wp が Ra。杭全体が GWL 以深、γc=24.5

---

### Task 1: 検算ハーネスと名前空間

**Files:**
- Create: `js/namespace.js`
- Create: `js/format.js`
- Create: `tests/run-node-checks.cjs`

- [ ] **Step 1: ハーネスを先に書く（まだ PASS する項目は namespace と format だけ）**

`tests/run-node-checks.cjs`:

```javascript
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const files = [
  "js/namespace.js",
  "js/format.js",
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

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("All checks passed");
```

- [ ] **Step 2: 実装前に実行して失敗することを確認**

Run: `cd /Users/qitengyiming/Documents/Grok/work/pile-foundation && node tests/run-node-checks.cjs`

Expected: `ENOENT`（ファイルがまだ無い）

- [ ] **Step 3: 最小実装**

`js/namespace.js`:

```javascript
window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.tables = window.PileFoundation.tables || {};
window.PileFoundation.calc = window.PileFoundation.calc || {};
window.PileFoundation.draw = window.PileFoundation.draw || {};
```

`js/format.js`:

```javascript
window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.format = (function () {
  function num(value, digits) {
    if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
      return "—";
    }
    const d = digits === undefined ? 2 : digits;
    return Number(value).toLocaleString("ja-JP", {
      minimumFractionDigits: 0,
      maximumFractionDigits: d,
    });
  }

  function fixed(value, digits) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    return Number(value).toFixed(digits);
  }

  function okNg(ok) {
    return ok ? "OK" : "NG";
  }

  function flagLabel(flag) {
    return flag ? "要確認" : "—";
  }

  return { num, fixed, okNg, flagLabel };
})();
```

- [ ] **Step 4: 検算を通す**

Run: `node tests/run-node-checks.cjs`

Expected: `All checks passed`（`format.num` は ja-JP で `12.35`）

- [ ] **Step 5: Commit**

```bash
git add js/namespace.js js/format.js tests/run-node-checks.cjs
git commit -m "test: add Node harness, namespace, and number format"
```

---

### Task 2: 案件の正規化と入力検証

**Files:**
- Create: `js/calc/project.js`
- Modify: `tests/run-node-checks.cjs`（`js/calc/project.js` を files 配列に追加）

- [ ] **Step 1: 失敗する検算を追加**

`run-node-checks.cjs` の format 断言の後に追加:

```javascript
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
```

- [ ] **Step 2: 実行して失敗することを確認**

Run: `node tests/run-node-checks.cjs`

Expected: `ENOENT` for `js/calc/project.js` または `PF.calc.project` が無い

- [ ] **Step 3: 実装**

`js/calc/project.js` — 許可組み合わせは仕様 §6 の表そのもの。`normalize` は欠落フィールドに既定を入れ、不正なら `Error` を投げる。

```javascript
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
      };
    });

    const spec = raw.pileSpec || {};
    finitePositive(Number(spec.diameter_m), "杭径");
    finitePositive(Number(spec.length_m), "杭長");
    if (!isAllowedCombo(spec.pileType, spec.method)) {
      throw new Error("杭種と施工法の組み合わせが対象外です");
    }
    if (spec.pileType === "rotary_steel" && spec.rotaryBladeRatio !== 1.5 && spec.rotaryBladeRatio !== 2.0) {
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
        omittedIds: Array.isArray(arr.omittedIds) ? arr.omittedIds.slice() : [],
        specOverrides: arr.specOverrides || {},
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
```

- [ ] **Step 4: 検算を通す**

Run: `node tests/run-node-checks.cjs`

Expected: `All checks passed`

- [ ] **Step 5: Commit**

```bash
git add js/calc/project.js tests/run-node-checks.cjs
git commit -m "feat: validate pile project and allowed type-method pairs"
```

---

### Task 3: H24 参考表（qd・fi・安全率・材料）

**Files:**
- Create: `js/tables/materials.js`
- Create: `js/tables/safetyFactors.js`
- Create: `js/tables/qd.js`
- Create: `js/tables/skinFriction.js`
- Modify: `tests/run-node-checks.cjs`（上記 4 ファイルを `project.js` の前に読む）

- [ ] **Step 1: 表の検算を追加**

```javascript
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
```

- [ ] **Step 2: 実行して失敗することを確認**

Run: `node tests/run-node-checks.cjs`

Expected: 表モジュール無しで失敗

- [ ] **Step 3: 表を実装（仕様 7.2–7.4 の初期値）**

`js/tables/materials.js`:

```javascript
window.PileFoundation.tables.materials = {
  GAMMA_W: 10,
  GAMMA_CONCRETE: 24.5,
  GAMMA_STEEL: 78.5,
  E_CONCRETE: 2.5e7,
  E_STEEL: 2.0e8,
};
```

`js/tables/safetyFactors.js`:

```javascript
window.PileFoundation.tables.safetyFactors = (function () {
  function group(type) {
    if (type === "seismic_l2_t1" || type === "seismic_l2_t2") return "l2";
    if (type === "seismic_l1" || type === "wind") return "short";
    return "long";
  }
  function pushN(type) {
    const g = group(type);
    if (g === "l2") return null;
    return g === "short" ? 2 : 3;
  }
  function pullN(type) {
    const g = group(type);
    if (g === "l2") return null;
    return g === "short" ? 1.5 : 3;
  }
  return { group, pushN, pullN };
})();
```

`js/tables/qd.js` — `lookup({ method, soilType, nValue, rotaryBladeRatio, innerExcavationTip, overrides })`:

- `cast_in_place`: sand `min(3000,100N)`、gravel `min(5000,3000+50N)`、clay `min(1500,30N)`、rock `5000`、`areaKind:"pile"`、`applicable:true`
- `driven_hammer` / `driven_vibro`: `min(15000,300N)`（N は呼び出し側で既に 1D 平均。ここでも N>100 なら 100 として 300×100=30000 ではなく、仕様どおり N≤100 かつ qd≤15000 → `Nuse=min(nValue,100); qd=min(15000,300*Nuse)`）
- `inner_excavation` + `final_blow`: 打込みと同じ
- `inner_excavation` + `cement_milk`: sand `min(7500,150N)`、gravel `min(10000,200N)`、他は計算するが `applicable:false`
- `pre_boring`: セメントミルクと同じ
- `soil_cement`: セメントミルクと同じ、`areaKind:"soil_cement_column"`
- `rotary`: 1.5 砂 120N≤6000、1.5 礫 130N≤6500、2.0 砂 100N≤5000、2.0 礫 115N≤5750。他は `applicable:false`。`areaKind:"blade"`

`js/tables/skinFriction.js` — `fi({ method, soilType, nValue, cohesion, overrides })`:

- 場所打ち・鋼管ソイルセメント: 砂 5N≤200、粘性土は N<5 かつ c 無しなら `{ fi:0, skip:true, note:"N<5 のため N 式不使用" }`、それ以外は c があれば min(c,150) を優先、なければ min(10N,150)
- 打込み・回転: 砂礫 2N≤200、粘性土 c または 10N≤150
- 中掘り・プレボーリング: 砂礫 2N≤150、粘性土同様 ≤150
- `capped` は頭打ちしたとき true

overrides は `raw.tableOverrides.qd` / `.skinFriction` があれば関数先頭で係数を差し替える（キーが無い項目は初期表）。

- [ ] **Step 4: 検算を通す**

Run: `node tests/run-node-checks.cjs`

Expected: `All checks passed`

- [ ] **Step 5: Commit**

```bash
git add js/tables tests/run-node-checks.cjs
git commit -m "feat: add H24 reference tables for qd, skin friction, and safety factors"
```

---

### Task 4: 地盤交差・先端 N・1D 控除・有効重量

**Files:**
- Create: `js/calc/soil.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: CIP-1 の地盤検算を追加**

```javascript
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
```

- [ ] **Step 2: 失敗を確認**

Run: `node tests/run-node-checks.cjs`

Expected: `soil` が無い

- [ ] **Step 3: 実装**

`buildLayers`: 上から thickness を累積し `depthTop` / `depthBottom` を付ける。

`tipAverageN(layers, tipDepth, D)`: 区間 `[tipDepth-D, tipDepth+D]` を層と交差させ、交差長で N を加重平均。下方に層が無ければ存在する交差だけで平均し `truncated:true`。

`skinSegments(layers, headDepth, length, D)`: 杭区間 `[headDepth, headDepth+length-D]` と各層の重なり。`length_m>0` のセグメントだけ返す。各要素は `{ layerId, soilType, nValue, cohesion_kNm2, length_m, overlapTop, overlapBottom }`。

`effectivePileWeight`: GWL 以深は `(gamma-gammaW)*A*Lsub`、以浅は `gamma*A*Labove`。杭区間と GWL の交差で分割。

`steelArea(D_m, t_mm, corrosion_mm)`: `t_eff=max(t-corrosion,0)` mm。外径 D、内径 `D-2*t_eff/1000`。中実にしない。

`tipArea({ pileType, diameter_m, rotaryBladeRatio, soilCementDiameter_m })`: 回転は `π/4*(ratio*D)²`、ソイルセメントはソイルセメント径、他は杭径。

- [ ] **Step 4: 検算を通す**

Run: `node tests/run-node-checks.cjs`

Expected: `All checks passed`

- [ ] **Step 5: Commit**

```bash
git add js/calc/soil.js tests/run-node-checks.cjs
git commit -m "feat: compute soil intersections, tip N, and 1D skin exclusion"
```

---

### Task 5: 軸方向支持力（場所打ち CIP-1）

**Files:**
- Create: `js/tables/kvCoeff.js`
- Create: `js/calc/bearing.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: CIP-1 手計算を検算に書く**

```javascript
const B = PF.calc.bearing;
const cip = B.calculate({
  spec: valid.pileSpec,
  footing: valid.footing,
  layers: built,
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

const cipL2 = B.calculate({
  spec: valid.pileSpec,
  footing: valid.footing,
  layers: built,
  loadType: "seismic_l2_t1",
  deByLayerId: {},
  gwl_m: 2,
});
assert("L2 no Ra", cipL2.raApplicable === false && cipL2.ra === null);
assert("L2 no Pta", cipL2.ptaApplicable === false && cipL2.pta === null);

const fric = B.calculate({
  spec: Object.assign({}, valid.pileSpec, { bearingType: "friction" }),
  footing: valid.footing,
  layers: built,
  loadType: "permanent",
  deByLayerId: {},
  gwl_m: 2,
});
assert("friction Qp=0", approx(fric.qp, 0, 1e-9));
```

Kv: `a=0.022*(L/D)+0.58` を 0.5〜2.0 にクリップ。`Kv=a*(A*E/L)`。CIP-1 で `L/D=15`、`a=0.022*15+0.58=0.91`、`Kv=0.91*A*2.5e7/18`。`assert("CIP Kv", approx(cip.kv, 0.91 * A * 2.5e7 / 18, 1))`

- [ ] **Step 2: 失敗を確認**

- [ ] **Step 3: `bearing.calculate` を実装**

処理順: tip N → qd 表 → tipArea → Qp（摩擦杭は 0）→ skinSegments → 各セグメント fi×De（De 缺落は 1.0）→ Qs → Ru → Wp → pushN/pullN → Ra/Pta または null → kvCoeff → Kv。

戻り値:

```javascript
{
  qd, nTip, ap, areaKind, qp, qs, ru, wp, ra, pta,
  raApplicable, ptaApplicable, nPush, nPull, kv, aKv,
  skinBreakdown: [{ layerId, length_m, fi, de, fiUsed }],
  flags: string[],
  applicableQd: boolean
}
```

`js/tables/kvCoeff.js`:

```javascript
window.PileFoundation.tables.kvCoeff = (function () {
  function a(pileType, L, D) {
    const raw = pileType === "cast_in_place_rc" ? 0.022 * (L / D) + 0.58 : 0.014 * (L / D) + 0.72;
    return Math.max(0.5, Math.min(2.0, raw));
  }
  return { a };
})();
```

- [ ] **Step 4: 検算を通す**

- [ ] **Step 5: Commit**

```bash
git add js/tables/kvCoeff.js js/calc/bearing.js tests/run-node-checks.cjs
git commit -m "feat: calculate H24 axial capacity for CIP including 1D cutoff"
```

---

### Task 6: 他杭種の先端面積・qd・fi

**Files:**
- Modify: `js/calc/bearing.js`（鋼断面 Wp、Aw、ソイルセメント柱）
- Modify: `js/calc/soil.js`（`steelArea` / `tipArea` が未実装ならここ）
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: 検算**

```javascript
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
const rotLayers = S.buildLayers([
  { id: "S", name: "砂", thickness_m: 30, soilType: "sand", nValue: 40, gamma_kNm3: 18, gammaSat_kNm3: 20 },
]);
const rot = B.calculate({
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
```

中掘り最終打撃は同じ N で打込み qd と一致。PHC+pre_boring 砂 N=20 は 150*20=3000。

- [ ] **Step 2–4: 実装して通す**

Wp の断面: `cast_in_place_rc` / `phc` / `sc` は杭径円、鋼系は `steelArea`、ソイルセメントの先端 A は柱径でも Wp は鋼管断面。

- [ ] **Step 5: Commit**

```bash
git add js/calc/bearing.js js/calc/soil.js tests/run-node-checks.cjs
git commit -m "feat: support all six pile types in axial capacity"
```

---

### Task 7: 液状化 FL と De

**Files:**
- Create: `js/tables/liquefaction.js`
- Create: `js/calc/liquefaction.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: 検算**

H24 V の参考実装として、次の区分を `tables/liquefaction.js` に固定する（上書き可）。

De（L1 / L2 共通テーブル、FL で引く）:

| FL | De |
|----|----|
| FL > 1.0 | 1.0 |
| 0.6 < FL ≤ 1.0 | 2/3 |
| FL ≤ 0.6 | 1/3 |

対象外: GWL 以浅、`liquefiable===false`、砂・礫以外、Fc/D50 不足。対象外は `de=1`、`status:"skipped"`。

簡易 FL（参考）:

- `σv`, `σv'` を層中央で計算（上載 γ、GWL 以深は水中有効）
- `L = kh * σv / σv'`（kh はケースの L1 または L2）
- `R = 0.0882 * sqrt(N_a / 1.7)` を初期式とする（Na は Fc 補正しない生 N を第1版既定とし、Fc 補正は overrides で後から足せる）。ゼロ除算しない。
- `FL = R / L`（L=0 なら skipped）

検算用の層: 厚さ 10m 砂 N=10、GWL=0、γsat=19、kh=0.2、層中央 5m。  
`σv = 19*5`、`σv' = (19-10)*5`、`L=0.2*95/45`、`R=0.0882*sqrt(10/1.7)`、`FL=R/L`。

```javascript
const liq = PF.calc.liquefaction.evaluate({
  layers: S.buildLayers([{ id: "S", name: "砂", thickness_m: 10, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 19, liquefiable: true, fc_pct: 10, d50_mm: 0.3 }]),
  gwl_m: 0,
  kh: 0.2,
});
assert("liq has FL", Number.isFinite(liq[0].FL));
assert("de is 1, 2/3 or 1/3", [1, 2 / 3, 1 / 3].indexOf(liq[0].de) !== -1);
```

Fc 未入力の液状化対象層:

```javascript
const skip = PF.calc.liquefaction.evaluate({
  layers: S.buildLayers([{ id: "S", name: "砂", thickness_m: 10, soilType: "sand", nValue: 10, gamma_kNm3: 18, gammaSat_kNm3: 19, liquefiable: true }]),
  gwl_m: 0,
  kh: 0.2,
});
assert("missing Fc skipped", skip[0].status === "skipped" && skip[0].de === 1);
```

- [ ] **Step 2–4: 実装して通す**

`evaluate` は層ごとの `{ layerId, status, R, L, FL, de, note }`。

- [ ] **Step 5: Commit**

```bash
git add js/tables/liquefaction.js js/calc/liquefaction.js tests/run-node-checks.cjs
git commit -m "feat: add reference FL liquefaction and De factors"
```

---

### Task 8: kH・β・杭頭バネ

**Files:**
- Create: `js/tables/khAlpha.js`
- Create: `js/calc/springs.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: 検算**

既定: `E0=2800N`、α 常時 1 / 地震 2、`kH0=α E0 / 0.3`、`kH=kH0*(D/0.3)^(-3/4)`。

N=15、D=1.2、常時:

```javascript
const E0 = 2800 * 15;
const kH0 = (1 / 0.3) * 1 * E0;
const kH = kH0 * Math.pow(1.2 / 0.3, -0.75);
const I = Math.PI * Math.pow(1.2, 4) / 64;
const EI = 2.5e7 * I;
const beta = Math.pow((kH * 1.2) / (4 * EI), 0.25);
const K1 = 4 * EI * Math.pow(beta, 3);
const K2 = 2 * EI * Math.pow(beta, 2);
const K4 = 2 * EI * beta;
```

`springs.calculate({ D, E, I, nValue, loadType, e0Method:"n_value" })` が上と一致（相対誤差 1e-6）。

ヒンジ (`headJoint:"hinge"`): K4=0、K2=0、K1=2*EI*β³（自由杭頭の水平剛性）。

- [ ] **Step 3: `khAlpha.js`**

```javascript
window.PileFoundation.tables.khAlpha = {
  methods: {
    n_value: { permanent: 1, seismic: 2, e0FromN: 2800 },
    plate: { permanent: 1, seismic: 2 },
    borehole: { permanent: 4, seismic: 8 },
    lab: { permanent: 4, seismic: 8 },
  },
  alpha: function (method, loadType) {
    const m = this.methods[method] || this.methods.n_value;
    const short = loadType !== "permanent" && loadType !== "temperature";
    return short ? m.seismic : m.permanent;
  },
};
```

β 区間平均 N は `soil.weightedN(layers, head, head+1/β)` だが、初回は杭頭層 N で β を出し、必要なら 1 回だけ平均 N で更新する（反復は 1 回まで）。

- [ ] **Step 5: Commit**

```bash
git add js/tables/khAlpha.js js/calc/springs.js tests/run-node-checks.cjs
git commit -m "feat: compute kH, beta, and pile-head springs"
```

---

### Task 9: 変位法（平面内 3×3）

**Files:**
- Create: `js/calc/arrangement.js`（格子節点）
- Create: `js/calc/displacement.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: 1 本杭の検算（図心、常時、V と Hx と My）**

節点が原点 1 本、Kv と K1–K4 既知なら

```
P = V
H = Hx
M = My
δv = V / Kv
δh = 解、α = 解
```

2 本杭 x=±1.5m、同じ Kv、V のみ、Hx=My=0:

`P_each = V/2`、`α=0`、`δh=0`。

2 本杭 x=±1.5m、My のみ、V=Hx=0:

`P_right = -P_left`、`Σ P x = My`。

行列（X 平面、杭 i の座標 x_i、鉛直杭）:

```
Σ Kv        0         Σ Kv x     | δv   |   | V  |
0           Σ K1      Σ K2       | δh   | = | H  |
Σ Kv x      Σ K2      Σ(Kv x²+K4)| α    |   | M  |
```

斜杭第1版: `inclination_deg` が 0 でなければ計算は続けるが `flags` に「斜杭は鉛直として処理（傾斜は未対応）」を出し、θ=0 で解く。

`arrangement.nodes(rows, cols, spacingX, spacingY, omittedIds)`:

- 行・列の中心が原点。3×3、間隔 3m なら座標は -3,0,3。
- id は `r{row}c{col}`（0 始まり）。
- omitted は配列から除く。

- [ ] **Step 3: 3×3 はガウス消去を `displacement.solve3` に置く。特異なら Error。**

`solveCase({ nodes, kv, springs, V, H, M })` → `{ dv, dh, rotation, piles:[{ id, x, y, P, H, M, dv, dh }] }`。

X ケースは座標 x と Hx, My。Y ケースは座標 y と Hy, Mx（符号: 正の Mx が +y 側を押込みにする向きを関数コメントに書く）。

- [ ] **Step 5: Commit**

```bash
git add js/calc/arrangement.js js/calc/displacement.js tests/run-node-checks.cjs
git commit -m "feat: solve in-plane pile-group displacement"
```

---

### Task 10: Chang 深度方向

**Files:**
- Create: `js/calc/chang.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: 杭頭値の一致**

剛結（θ=α）の無限長杭:

```
y(0) は変位法の dh と一致（同じ H, M, β, EI）
```

公式（z は杭頭からの深さ）:

```
y(z) = e^{-βz} ( (H + β M) / (2 EI β³) * cos(βz) + M / (2 EI β²) * sin(βz) )
```

ただし変位法が与える杭頭 H, M を使い、`y(0)` が `(H+βM)/(2 EI β³)` になることを assert する。固定条件とばね定義が食い違う場合は、ばね側（K1–K4）から逆算した y(0)= (K4 H − K2 M) / (K1 K4 − K2²) を正とし、Chang の定数をそれに合わせる。

せん断 `S(z)`、モーメント `M(z)`、地盤反力 `p=kH D y` を 0.5m ピッチで `length` まで出す。

- [ ] **Step 5: Commit**

```bash
git add js/calc/chang.js tests/run-node-checks.cjs
git commit -m "feat: add Chang depth profiles for M, S, y, p"
```

---

### Task 11: 断面応力度

**Files:**
- Create: `js/tables/allowableStress.js`
- Create: `js/calc/section.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1: 場所打ちと鋼管の検算**

場所打ち円形・単鉄筋（換算 n=15）:

- 軸力 P(kN)、曲げ M(kNm) を N, mm に揃えて σc, σs を出す。
- 引張鉄筋 As = 本数 × 公称断面積。D29=642 mm² を `tables/allowableStress.js` の公称面積表に置く。
- 許容: σca は σck から床版ツール同様の参考表（σck=24 → σca=8 N/mm² を初期）、σsa は SD345 常時 180、L1 は 1.5 倍を初期（上書き可）。L2 は `checkApplicable:false`。

鋼管: 腐食後断面の σ = P/A ± M/Z、τ = 2H/A。σa, τa は SKK400 参考値を表に置く（常時 140 N/mm² 級を初期、画面上書き）。

PHC / SC は軸力＋曲げの略算を出し `approximate:true`。

```javascript
const sec = PF.calc.section.check({
  spec: valid.pileSpec,
  loadType: "permanent",
  P_kN: 2000,
  M_kNm: 400,
  H_kN: 150,
});
assert("CIP section has sigma_c", Number.isFinite(sec.sigma_c));
assert("L1 applicable", sec.checkApplicable === true);

const secL2 = PF.calc.section.check({ spec: valid.pileSpec, loadType: "seismic_l2_t1", P_kN: 2000, M_kNm: 800, H_kN: 300 });
assert("L2 section not judged", secL2.checkApplicable === false);
```

- [ ] **Step 5: Commit**

```bash
git add js/tables/allowableStress.js js/calc/section.js tests/run-node-checks.cjs
git commit -m "feat: add pile section stress checks by pile type"
```

---

### Task 12: 杭頭結合

**Files:**
- Create: `js/calc/pileHead.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1:** 剛結時は押抜き τp、支圧 σb、仮想 RC の σc/σs を計算して有限値。ヒンジは `{ skipped:true, reason:"ヒンジ結合のため杭頭結合照査なし" }`。許容値は杭頭結合メモの参考初期値を `tables/allowableStress.js` に置き上書き可。

- [ ] **Step 5: Commit**

```bash
git add js/calc/pileHead.js js/tables/allowableStress.js tests/run-node-checks.cjs
git commit -m "feat: add pile-head punching and bearing checks"
```

---

### Task 13: 間隔チェックと design オーケストレーション

**Files:**
- Create: `js/tables/spacing.js`
- Create: `js/calc/spacing.js`
- Create: `js/calc/design.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1:**

`spacing.check` : min(spacingX,spacingY) < 2.5 D なら `{ ok:false, ratio, threshold:2.5 }`。計算は止めない。

`design.run(rawProject)`:

1. `project.normalize`
2. `soil.buildLayers`
3. 節点生成
4. 各 loadCase: 液状化（L1 kh / L2 kh）→ deByLayerId → bearing → springs（β 区間 N）→ displacement X と Y → 各杭の支配的 M,H（絶対値最大）で Chang・section・pileHead
5. 戻り `{ project, nodes, spacing, cases:[{ loadCase, liquefaction, bearing, springs, dispX, dispY, piles, flags }] }`

不正入力は例外。L2 ケースで `bearing.raApplicable===false` を assert。

- [ ] **Step 5: Commit**

```bash
git add js/tables/spacing.js js/calc/spacing.js js/calc/design.js tests/run-node-checks.cjs
git commit -m "feat: orchestrate full pile design per load case"
```

---

### Task 14: 画面骨格（タブ・免責・入力）

**Files:**
- Create: `index.html`
- Create: `css/styles.css`
- Create: `js/app.js`

- [ ] **Step 1: `index.html` を置く**

構成:

- `header.site-header` タイトル「杭基礎 設計補助ツール（H24 参照）」
- 仕様 §12 の免責文を `.disclaimer-banner` にそのまま載せる
- プリセット行（後で `presets.js` が埋める）
- `nav.tabs` ボタン 8 つ。`data-tab` は `soil|spec|arrange|loads|stability|section|compare|report`
- 各 `section.tab-panel`。非アクティブは `hidden`
- 地盤: 層の表（追加・削除）、GWL、地盤種別、kh
- 杭仕様: 杭種セレクトを変えると施工法オプションを `ALLOWED` で差し替え。回転杭だけ羽根比、中掘りだけ先端処理
- 配置: Lx,Ly,Df,depthGL, 行・列・間隔、中抜きチェック（生成後の格子）
- 荷重: ケース行の表
- 安定・断面・比較・計算書: 結果を挿す空の `#stabilityOut` 等
- スクリプトは依存順:

```html
<script src="js/namespace.js"></script>
<script src="js/format.js"></script>
<script src="js/tables/materials.js"></script>
<script src="js/tables/safetyFactors.js"></script>
<script src="js/tables/qd.js"></script>
<script src="js/tables/skinFriction.js"></script>
<script src="js/tables/kvCoeff.js"></script>
<script src="js/tables/khAlpha.js"></script>
<script src="js/tables/liquefaction.js"></script>
<script src="js/tables/allowableStress.js"></script>
<script src="js/tables/spacing.js"></script>
<script src="js/calc/project.js"></script>
<script src="js/calc/soil.js"></script>
<script src="js/calc/liquefaction.js"></script>
<script src="js/calc/bearing.js"></script>
<script src="js/calc/springs.js"></script>
<script src="js/calc/arrangement.js"></script>
<script src="js/calc/displacement.js"></script>
<script src="js/calc/chang.js"></script>
<script src="js/calc/section.js"></script>
<script src="js/calc/pileHead.js"></script>
<script src="js/calc/spacing.js"></script>
<script src="js/calc/compare.js"></script>
<script src="js/calc/design.js"></script>
<script src="js/draw/soilLog.js"></script>
<script src="js/draw/arrangement.js"></script>
<script src="js/draw/diagrams.js"></script>
<script src="js/presets.js"></script>
<script src="js/report.js"></script>
<script src="js/app.js"></script>
```

比較・描画・プリセット・計算書が未実装の間は空の IIFE を置いて `app.js` が落ちないようにする:

```javascript
window.PileFoundation.calc.compare = { run: function () { return { rows: [], note: "未接続" }; } };
window.PileFoundation.draw = window.PileFoundation.draw || {};
window.PileFoundation.draw.soilLog = { render: function () {} };
window.PileFoundation.draw.arrangement = { render: function () {} };
window.PileFoundation.draw.diagrams = { render: function () {} };
window.PileFoundation.presets = window.PileFoundation.presets || { builtin: [], loadAll: function () { return []; } };
window.PileFoundation.report = { render: function (el) { el.textContent = "計算書は次のタスクで接続します"; } };
```

これらスタブは後タスクで本番ファイルに置き換える。

- [ ] **Step 2: CSS** は `rc-slab-design/css/styles.css` の変数・header・disclaimer・panel・field-grid・OK/NG をコピーし、タブ用を足す:

```css
.tabs { display: flex; flex-wrap: wrap; gap: 0.35rem; padding: 0.75rem 1.5rem 0; }
.tabs button { border: 1px solid var(--line); background: #fff; border-radius: 8px 8px 0 0; padding: 0.45rem 0.8rem; color: var(--muted); }
.tabs button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
.tab-panel { padding: 1rem 1.5rem 3rem; }
.tab-panel[hidden] { display: none; }
```

印刷: `.no-print` を `@media print` で `display:none`。計算書だけ出す。

- [ ] **Step 3: `app.js`**

- `$` で id 取得
- タブ切替
- `readProject()` が入力から案件オブジェクトを組む
- `input` / `change` で `recalc()`: `try { last = PF.calc.design.run(readProject()) } catch (e) { エラーを #calcError に出す; 結果 DOM を空に }`
- 成功時は安定タブに Ra/Pta/変位、断面タブに σ、フラグ一覧
- 杭種変更で施工法 option を作り直す

- [ ] **Step 4: `open index.html` でタブが切り替わり、CIP 既定値で安定タブに数値が出せること。** `node tests/run-node-checks.cjs` は赤にしない。

- [ ] **Step 5: Commit**

```bash
git add index.html css/styles.css js/app.js
git commit -m "feat: add tabbed H24 pile UI shell and live recalc"
```

---

### Task 15: Canvas 図

**Files:**
- Create: `js/draw/soilLog.js`（スタブを置き換え）
- Create: `js/draw/arrangement.js`
- Create: `js/draw/diagrams.js`
- Modify: `index.html`（`<canvas id="soilLog">` 等）
- Modify: `js/app.js`（recalc 後に render）

- [ ] **Step 1–3:**

柱状図: 層を上から色分け、N を横棒、GWL 破線、杭を縦線（頭〜先端）。

配置図: フーチング矩形、杭円、中抜きは破線、原点十字、寸法。

断面力: 選んだ杭・ケースの M(z) を折れ線。軸は深度下向き。

`file://` でも動くよう外部ライブラリは使わない。

- [ ] **Step 4:** ブラウザで 3 図が描画されることを確認。

- [ ] **Step 5: Commit**

```bash
git add js/draw index.html js/app.js
git commit -m "feat: draw soil log, pile layout, and M diagram"
```

---

### Task 16: 形式比較

**Files:**
- Create: `js/calc/compare.js`（スタブ置き換え）
- Modify: `js/app.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1:** 同一地盤・配置・常時荷重で、場所打ち / 鋼管打込み / PHC プレボ の 3 シナリオを回し、各 `bearing.ra` と `flags` を行にする。単価は `tables/materials.js` の概算単価（円/m、上書き可）。費用 = 単価 × 杭長 × 本数。正式積算ではない注記を必ず付ける。

- [ ] **Step 5: Commit**

```bash
git add js/calc/compare.js js/tables/materials.js js/app.js tests/run-node-checks.cjs
git commit -m "feat: compare pile types on the same ground and loads"
```

---

### Task 17: 計算書

**Files:**
- Create: `js/report.js`
- Modify: `index.html`（`#reportRoot`）
- Modify: `css/styles.css`（`@media print`）

- [ ] **Step 1:** `report.render(el, lastResult)` が次をこの順で HTML にする。

1. 仕様 §12 の免責（画面と同じ文言）
2. 案件情報
3. 地盤表・液状化表
4. 杭仕様・qd/fi 内訳（1D 控除が見える）
5. ケースごとの Ra/Pta または「L2 対象外」
6. 変位・各杭 P/H/M
7. 断面・杭頭
8. フラグ一覧

印刷ボタンは `window.print()`。

- [ ] **Step 5: Commit**

```bash
git add js/report.js index.html css/styles.css
git commit -m "feat: add printable H24 pile calculation report"
```

---

### Task 18: プリセット・保存・JSON

**Files:**
- Create: `js/presets.js`
- Modify: `js/app.js`
- Modify: `tests/run-node-checks.cjs`

- [ ] **Step 1:** `STORAGE_KEY = "pile-foundation-saved-v1"`。`VERSION=1`。

組み込み 3 件（仕様 §9）:

1. `cip1200` — Task 5 の CIP-1、3×3 間隔 3m、常時 V=12000 Hx=800 My=2400、L1 は V 同じ Hx=1600 My=4800
2. `steel800` — 鋼管 D=0.8 t=12 腐食 1、打込み、砂れき N=40 支持、同じ配置
3. `rotary15` — 回転 1.5Dw D=0.8、砂 N=40

`serialize` / `parse`。未知 version は Error。Node で builtin[0] を `design.run` して Ra 有限を assert。

- [ ] **Step 5: Commit**

```bash
git add js/presets.js js/app.js tests/run-node-checks.cjs
git commit -m "feat: add built-in presets and JSON project save"
```

---

### Task 19: ブラウザ検算ページ・README・SESSION

**Files:**
- Create: `tests/calc.test.html`（同じ断言をブラウザで表示。計算コアを相対パスで読む）
- Create: `README.md`
- Create: `SESSION.md`

README に書くこと:

- 起動: `open index.html`
- 検算: `node tests/run-node-checks.cjs`
- 免責（仕様 §12）
- 対象杭種 6、L2 は断面力参考
- H29 / R7 を混在させない

SESSION に決定事項・パス・次候補（ねじり連成、M-φ、群杭 μ は対象外のまま）。

- [ ] **Step 4:** `node tests/run-node-checks.cjs` がすべて PASS。README の起動手順どおり `index.html` が開く。

- [ ] **Step 5: Commit**

```bash
git add tests/calc.test.html README.md SESSION.md
git commit -m "docs: add README, session notes, and browser calc checks"
```

---

## 自己レビュー

**仕様カバー**

| 仕様 | タスク |
|------|--------|
| 静的 HTML、名前空間、file:// | 1, 14 |
| タブ 8 画面 | 14 |
| 案件 JSON version | 2, 18 |
| 杭種×施工法 | 2, 6 |
| 液状化 | 7, 13 |
| qd / fi / 安全率 / 1D / 先端 N | 3–5 |
| 6 杭種の A, Wp | 6 |
| Kv / kH α / β / バネ | 5, 8 |
| 変位法（ねじりなし） | 9 |
| Chang | 10 |
| 断面・杭頭・L2 非判定 | 11, 12 |
| 間隔 2.5D（R7 μ なし） | 13 |
| 比較・計算書・免責 | 16, 17 |
| プリセット 3 | 18 |
| Node 必須検算 | 1–13, 18 |

**プレースホルダ:** 無し。スタブは Task 14 で明示し、15–18 で置き換える。

**型の一貫:** `pileType` / `method` / `loadType` は Task 2 の定数を全タスクで使う。支持力戻りは `ra` / `pta` / `raApplicable`。
