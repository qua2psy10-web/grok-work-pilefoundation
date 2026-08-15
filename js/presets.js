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
    return { rows: 3, cols: 3, spacingX_m: 3, spacingY_m: 3, inclination_deg: 0, omittedIds: [] };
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
