window.PileFoundation = window.PileFoundation || {};

window.PileFoundation.presets = (function () {
  const STORAGE_KEY = "pile-foundation-saved-v1";
  const VERSION = 1;

  // Node vm has no localStorage; keep a process-local copy so save/loadAll/remove stay usable.
  let memoryStore = [];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function groundCip1() {
    return {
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
    };
  }

  function footingCip1() {
    return { Lx_m: 8, Ly_m: 8, thickness_m: 2, depthGL_m: 2, embedment_m: 2 };
  }

  function arrangementCip1() {
    return { rows: 3, cols: 3, spacingX_m: 3, spacingY_m: 3, inclination_deg: 0, inclination_dir: "x", omittedIds: [] };
  }

  function loadsCip1() {
    return [
      { id: "C1", name: "常時", type: "permanent", V_kN: 12000, Hx_kN: 800, Hy_kN: 0, Mx_kNm: 0, My_kNm: 2400 },
      { id: "C2", name: "L1", type: "seismic_l1", V_kN: 12000, Hx_kN: 1600, Hy_kN: 0, Mx_kNm: 0, My_kNm: 4800 },
    ];
  }

  function projectOf(meta, pileSpec) {
    return {
      version: VERSION,
      meta: Object.assign(
        { projectName: "", bridgeName: "", location: "", author: "", date: "", notes: "" },
        meta
      ),
      ground: groundCip1(),
      pileSpec: pileSpec,
      footing: footingCip1(),
      arrangement: arrangementCip1(),
      loadCases: loadsCip1(),
      tableOverrides: {},
    };
  }

  const builtin = [
    {
      id: "cip1200",
      name: "場所打ちφ1200",
      description: "CIP-1、砂質支持、3×3、常時＋L1",
      data: projectOf(
        { projectName: "場所打ちφ1200" },
        {
          pileType: "cast_in_place_rc",
          method: "cast_in_place",
          bearingType: "end_bearing",
          diameter_m: 1.2,
          length_m: 18,
          E_kNm2: 2.5e7,
          fck_Nmm2: 24,
          rebarGrade: "SD345",
          rebarDia_mm: 29,
          rebarCount: 16,
          cover_mm: 100,
          stirrupDia_mm: 16,
          stirrupPitch_mm: 150,
          headJoint: "rigid",
        }
      ),
    },
    {
      id: "steel800",
      name: "鋼管杭打込み",
      description: "鋼管 D=0.8 t=12、打込み、同一地盤・配置",
      data: projectOf(
        { projectName: "鋼管杭打込み" },
        {
          pileType: "steel_pipe",
          method: "driven_hammer",
          bearingType: "end_bearing",
          diameter_m: 0.8,
          length_m: 18,
          wallThickness_mm: 12,
          corrosionAllowance_mm: 1,
          E_kNm2: 2.0e8,
          headJoint: "rigid",
        }
      ),
    },
    {
      id: "forum8-kui1",
      name: "FORUM8 Kui_1（場所打ち）",
      description: "基礎の設計サンプル。φ1200 L=25m、4×3、粘性土＋砂支持。H24 式で再計算するので数値は原票と一致しません。",
      data: {
        version: 1,
        meta: { projectName: "FORUM8 Kui_1 場所打ち杭", notes: "kiso-Kui_1.pdf の条件を移植。Kv・安全率は H24 側。" },
        ground: {
          groundWaterLevel_m: 0,
          groundType: "II",
          khL1: 0.2,
          khL2t1: 0.8,
          khL2t2: 1.6,
          layers: [
            { id: "L1", name: "粘性土", thickness_m: 5, soilType: "clay", nValue: 2, gamma_kNm3: 16, gammaSat_kNm3: 16.8, cohesion_kNm2: 30 },
            { id: "L2", name: "粘性土", thickness_m: 12, soilType: "clay", nValue: 3.8, gamma_kNm3: 16, gammaSat_kNm3: 16.8, cohesion_kNm2: 38 },
            { id: "L3", name: "砂質土", thickness_m: 6, soilType: "sand", nValue: 20, gamma_kNm3: 18, gammaSat_kNm3: 18.8 },
            { id: "L4", name: "砂質土", thickness_m: 2, soilType: "sand", nValue: 50, gamma_kNm3: 20, gammaSat_kNm3: 20.8 },
          ],
        },
        pileSpec: {
          pileType: "cast_in_place_rc",
          method: "cast_in_place",
          bearingType: "end_bearing",
          diameter_m: 1.2,
          length_m: 25,
          E_kNm2: 2.5e7,
          fck_Nmm2: 24,
          rebarGrade: "SD345",
          rebarDia_mm: 25,
          rebarCount: 24,
          cover_mm: 150,
          stirrupDia_mm: 16,
          stirrupPitch_mm: 150,
          headJoint: "rigid",
          dispAllowPermanent_mm: 15,
          dispAllowSeismic_mm: 15,
        },
        footing: { Lx_m: 11.4, Ly_m: 8.4, thickness_m: 2, depthGL_m: 0, embedment_m: 2.5 },
        arrangement: { rows: 3, cols: 4, spacingX_m: 3, spacingY_m: 3, inclination_deg: 0, inclination_dir: "x", omittedIds: [] },
        loadCases: [
          { id: "C1", name: "常時", type: "permanent", V_kN: 17019.8, Hx_kN: 0, Hy_kN: 0, Mx_kNm: 0, My_kNm: 0 },
          { id: "C2", name: "地震時Y", type: "seismic_l1", V_kN: 16627.4, Hx_kN: 196.2, Hy_kN: 3538.3, Mx_kNm: 33137.2, My_kNm: 3667.9 },
          { id: "C3", name: "地震時X", type: "seismic_l1", V_kN: 16627.4, Hx_kN: 2410.5, Hy_kN: 0, Mx_kNm: 0, My_kNm: 19623.1 },
        ],
        tableOverrides: {},
      },
    },
    {
      id: "forum8-kui2",
      name: "FORUM8 Kui_2（PHC 中掘り）",
      description: "基礎の設計サンプル。PHC φ800 B種、中掘りセメントミルク、5×4。杭長はタイプ1の 26 m（原票は行ごとに 26〜29 m）。H24 式で再計算するので数値は原票と一致しません。",
      data: {
        version: 1,
        meta: {
          projectName: "FORUM8 Kui_2 PHC 中掘り",
          notes: "kiso-Kui_2.pdf の条件を移植。杭長は全本 26 m。突出 2.7 m は杭頭を GL-2.7 m として表現。",
        },
        ground: {
          groundWaterLevel_m: 0,
          groundType: "II",
          khL1: 0.2,
          khL2t1: 0.8,
          khL2t2: 1.6,
          layers: [
            { id: "L1", name: "粘性土", thickness_m: 8.7, soilType: "clay", nValue: 2, gamma_kNm3: 16, gammaSat_kNm3: 16.8, cohesion_kNm2: 10 },
            { id: "L2", name: "粘性土", thickness_m: 4.35, soilType: "clay", nValue: 4, gamma_kNm3: 16, gammaSat_kNm3: 16.8, cohesion_kNm2: 20 },
            { id: "L3", name: "砂質土", thickness_m: 2.35, soilType: "sand", nValue: 20, gamma_kNm3: 18, gammaSat_kNm3: 18.8 },
            { id: "L4", name: "粘性土", thickness_m: 6.7, soilType: "clay", nValue: 15, gamma_kNm3: 16, gammaSat_kNm3: 16.8, cohesion_kNm2: 75 },
            { id: "L5", name: "砂質土", thickness_m: 1.2, soilType: "sand", nValue: 50, gamma_kNm3: 19, gammaSat_kNm3: 19.8 },
          ],
        },
        pileSpec: {
          pileType: "phc",
          method: "inner_excavation",
          bearingType: "end_bearing",
          diameter_m: 0.8,
          length_m: 26,
          wallThickness_mm: 110,
          innerExcavationTip: "cement_milk",
          E_kNm2: 4.0e7,
          fck_Nmm2: 80,
          headJoint: "rigid",
          dispAllowPermanent_mm: 15,
          dispAllowSeismic_mm: 15,
        },
        footing: { Lx_m: 10, Ly_m: 8, thickness_m: 2, depthGL_m: -2.7, embedment_m: 0 },
        arrangement: { rows: 4, cols: 5, spacingX_m: 2, spacingY_m: 2, inclination_deg: 0, inclination_dir: "x", omittedIds: [] },
        loadCases: [
          { id: "C1", name: "常時", type: "permanent", V_kN: 16475.8, Hx_kN: 0, Hy_kN: 1176.8, Mx_kNm: 3432.4, My_kNm: 0 },
          { id: "C2", name: "地震時", type: "seismic_l1", V_kN: 12749.1, Hx_kN: 0, Hy_kN: 3236.3, Mx_kNm: 14906.6, My_kNm: 0 },
        ],
        tableOverrides: {},
      },
    },
    {
      id: "rotary15",
      name: "回転杭1.5Dw",
      description: "回転杭 1.5Dw D=0.8 L=15",
      data: projectOf(
        { projectName: "回転杭1.5Dw" },
        {
          pileType: "rotary_steel",
          method: "rotary",
          bearingType: "end_bearing",
          diameter_m: 0.8,
          length_m: 15,
          wallThickness_mm: 12,
          corrosionAllowance_mm: 1,
          rotaryBladeRatio: 1.5,
          E_kNm2: 2.0e8,
          headJoint: "rigid",
        }
      ),
    },
  ];

  function storageAvailable() {
    try {
      return typeof window !== "undefined" && window.localStorage && typeof window.localStorage.getItem === "function";
    } catch (e) {
      return false;
    }
  }

  function readStore() {
    if (!storageAvailable()) return memoryStore.slice();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      return Array.isArray(parsed.cases) ? parsed.cases : [];
    } catch (e) {
      return [];
    }
  }

  function writeStore(cases) {
    memoryStore = cases.slice();
    if (!storageAvailable()) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, cases: cases }));
    } catch (e) {
      // quota / private mode: keep the in-memory copy
    }
  }

  function serialize(project) {
    const payload = {
      version: VERSION,
      data: project == null ? {} : clone(project),
    };
    return JSON.stringify(payload, null, 2);
  }

  function parse(json) {
    const obj = typeof json === "string" ? JSON.parse(json) : json;
    if (!obj || typeof obj !== "object") throw new Error("JSON が不正です");
    if (obj.version !== VERSION) {
      throw new Error("未対応の version です: " + obj.version);
    }
    if (obj.data && typeof obj.data === "object" && (obj.data.ground || obj.data.pileSpec || obj.data.version != null)) {
      return obj.data;
    }
    return obj;
  }

  function save(name, project) {
    const cases = readStore();
    const entry = {
      name: name || "無題",
      savedAt: new Date().toISOString(),
      version: VERSION,
      data: clone(project || {}),
    };
    const idx = cases.findIndex(function (c) {
      return c.name === entry.name;
    });
    if (idx >= 0) cases[idx] = entry;
    else cases.unshift(entry);
    writeStore(cases);
    return entry;
  }

  function loadAll() {
    return readStore();
  }

  function remove(name) {
    writeStore(
      readStore().filter(function (c) {
        return c.name !== name;
      })
    );
  }

  return {
    VERSION: VERSION,
    STORAGE_KEY: STORAGE_KEY,
    builtin: builtin,
    serialize: serialize,
    parse: parse,
    save: save,
    loadAll: loadAll,
    remove: remove,
  };
})();
