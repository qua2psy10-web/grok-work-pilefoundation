(function () {
  const $ = (id) => document.getElementById(id);
  const PF = window.PileFoundation;
  let last = null;

  const METHOD_LABELS = {
    cast_in_place: "場所打ち",
    driven_hammer: "打撃工法",
    driven_vibro: "振動工法",
    inner_excavation: "中掘り工法",
    rotary: "回転圧入",
    pre_boring: "プレボーリング",
    soil_cement: "ソイルセメント",
  };

  const PILE_TYPE_LABELS = {
    cast_in_place_rc: "場所打ちRC",
    steel_pipe: "鋼管杭",
    phc: "PHC",
    sc: "SC",
    steel_soil_cement: "鋼管ソイルセメント",
    rotary_steel: "回転杭",
  };

  const LOAD_TYPE_LABELS = {
    permanent: "常時",
    wind: "風時",
    temperature: "温度時",
    seismic_l1: "地震時 L1",
    seismic_l2_t1: "地震時 L2 Type I",
    seismic_l2_t2: "地震時 L2 Type II",
  };

  const SOIL_OPTIONS = [
    { value: "sand", label: "砂" },
    { value: "clay", label: "粘性土" },
    { value: "gravel", label: "砂れき" },
    { value: "rock", label: "岩" },
  ];

  const E_STEEL = 2.0e8;
  const E_CONCRETE = 2.5e7;
  const STEEL_TYPES = {
    steel_pipe: true,
    rotary_steel: true,
    steel_soil_cement: true,
  };

  let viewCaseId = "";
  let viewPileId = "";

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function numId(id) {
    const el = $(id);
    if (!el) return NaN;
    return parseNum(el.value, false);
  }

  function parseNum(value, emptyNull) {
    if (value === "" || value == null) return emptyNull ? null : NaN;
    const n = Number(value);
    return Number.isFinite(n) ? n : emptyNull ? null : NaN;
  }

  function isL2(type) {
    return type === "seismic_l2_t1" || type === "seismic_l2_t2";
  }

  function badge(ok) {
    if (ok == null) return "—";
    const cls = ok ? "badge badge-ok" : "badge badge-ng";
    return '<span class="' + cls + '">' + PF.format.okNg(ok) + "</span>";
  }

  function soilTypeSelectHtml(selected) {
    return SOIL_OPTIONS.map(function (o) {
      const sel = o.value === selected ? " selected" : "";
      return '<option value="' + o.value + '"' + sel + ">" + o.label + "</option>";
    }).join("");
  }

  function loadTypeSelectHtml(selected) {
    return Object.keys(LOAD_TYPE_LABELS).map(function (k) {
      const sel = k === selected ? " selected" : "";
      return '<option value="' + k + '"' + sel + ">" + LOAD_TYPE_LABELS[k] + "</option>";
    }).join("");
  }

  function showTab(name) {
    document.querySelectorAll(".tabs button").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === name);
    });
    document.querySelectorAll(".tab-panel").forEach(function (panel) {
      const id = panel.id.replace("tab-", "");
      panel.hidden = id !== name;
    });
    if (last) renderDrawings(last);
  }

  function fillMethodOptions() {
    const type = $("pileType").value;
    const allowed = (PF.calc.project.ALLOWED[type] || []).slice();
    const sel = $("method");
    const prev = sel.value;
    sel.innerHTML = allowed.map(function (m) {
      return '<option value="' + m + '">' + (METHOD_LABELS[m] || m) + "</option>";
    }).join("");
    if (allowed.indexOf(prev) !== -1) sel.value = prev;
  }

  function updateSpecVisibility() {
    const method = $("method").value;
    $("wrapRotary").hidden = method !== "rotary";
    $("wrapInner").hidden = method !== "inner_excavation";
  }

  function maybeDefaultE() {
    const type = $("pileType").value;
    const want = STEEL_TYPES[type] ? E_STEEL : E_CONCRETE;
    const cur = Number($("E").value);
    if (cur === E_STEEL || cur === E_CONCRETE || !Number.isFinite(cur)) {
      $("E").value = String(want);
    }
  }

  function attrNum(v, fallback) {
    if (v == null || v === "") return fallback === undefined ? "" : fallback;
    if (typeof v === "number" && !Number.isFinite(v)) return fallback === undefined ? "" : fallback;
    return v;
  }

  function addLayerRow(data) {
    data = data || {};
    const thk = attrNum(data.thickness_m != null ? data.thickness_m : data.thickness, 5);
    const n = attrNum(data.nValue, 10);
    const gamma = attrNum(data.gamma_kNm3 != null ? data.gamma_kNm3 : data.gamma, 18);
    const gammaSat = attrNum(data.gammaSat_kNm3 != null ? data.gammaSat_kNm3 : data.gammaSat, 20);
    const c = attrNum(data.cohesion_kNm2);
    const fc = attrNum(data.fc_pct);
    const d50 = attrNum(data.d50_mm);
    const liq = data.liquefiable ? " checked" : "";
    const cons = data.consolidating ? " checked" : "";
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><input type="text" class="ly-name" value="' + escapeHtml(data.name || "層") + '" /></td>' +
      '<td><input type="number" class="ly-thk" value="' + thk + '" step="0.1" min="0" /></td>' +
      '<td><select class="ly-type">' + soilTypeSelectHtml(data.soilType || "sand") + "</select></td>" +
      '<td><input type="number" class="ly-n" value="' + n + '" step="1" min="0" /></td>' +
      '<td><input type="number" class="ly-gamma" value="' + gamma + '" step="0.1" /></td>' +
      '<td><input type="number" class="ly-gammaSat" value="' + gammaSat + '" step="0.1" /></td>' +
      '<td><input type="number" class="ly-c" value="' + c + '" step="0.1" /></td>' +
      '<td><input type="number" class="ly-fc" value="' + fc + '" step="0.1" /></td>' +
      '<td><input type="number" class="ly-d50" value="' + d50 + '" step="0.01" /></td>' +
      '<td class="center"><input type="checkbox" class="ly-liq"' + liq + " /></td>" +
      '<td class="center"><input type="checkbox" class="ly-cons"' + cons + " /></td>" +
      '<td><button type="button" class="secondary ly-del">削除</button></td>';
    $("layerBody").appendChild(tr);
  }

  function addLoadRow(data) {
    data = data || {};
    const V = attrNum(data.V_kN != null ? data.V_kN : data.V, 0);
    const Hx = attrNum(data.Hx_kN != null ? data.Hx_kN : data.Hx, 0);
    const Hy = attrNum(data.Hy_kN != null ? data.Hy_kN : data.Hy, 0);
    const Mx = attrNum(data.Mx_kNm != null ? data.Mx_kNm : data.Mx, 0);
    const My = attrNum(data.My_kNm != null ? data.My_kNm : data.My, 0);
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><input type="text" class="lc-name" value="' + escapeHtml(data.name || "ケース") + '" /></td>' +
      '<td><select class="lc-type">' + loadTypeSelectHtml(data.type || "permanent") + "</select></td>" +
      '<td><input type="number" class="lc-V" value="' + V + '" step="10" /></td>' +
      '<td><input type="number" class="lc-Hx" value="' + Hx + '" step="10" /></td>' +
      '<td><input type="number" class="lc-Hy" value="' + Hy + '" step="10" /></td>' +
      '<td><input type="number" class="lc-Mx" value="' + Mx + '" step="10" /></td>' +
      '<td><input type="number" class="lc-My" value="' + My + '" step="10" /></td>' +
      '<td><button type="button" class="secondary lc-del">削除</button></td>';
    $("loadBody").appendChild(tr);
  }

  function removeLastRow(tbodyId, minRows) {
    const body = $(tbodyId);
    const rows = body.querySelectorAll("tr");
    if (rows.length <= minRows) return false;
    body.removeChild(rows[rows.length - 1]);
    return true;
  }

  function readLayers() {
    const rows = $("layerBody").querySelectorAll("tr");
    const layers = [];
    rows.forEach(function (tr, i) {
      const c = function (cls) {
        return tr.querySelector("." + cls);
      };
      layers.push({
        id: "L" + (i + 1),
        name: c("ly-name").value,
        thickness_m: parseNum(c("ly-thk").value, false),
        soilType: c("ly-type").value,
        nValue: parseNum(c("ly-n").value, false),
        gamma_kNm3: parseNum(c("ly-gamma").value, false),
        gammaSat_kNm3: parseNum(c("ly-gammaSat").value, false),
        cohesion_kNm2: parseNum(c("ly-c").value, true),
        fc_pct: parseNum(c("ly-fc").value, true),
        d50_mm: parseNum(c("ly-d50").value, true),
        liquefiable: c("ly-liq").checked,
        consolidating: c("ly-cons") ? c("ly-cons").checked : false,
      });
    });
    return layers;
  }

  function readLoadCases() {
    const rows = $("loadBody").querySelectorAll("tr");
    const cases = [];
    rows.forEach(function (tr, i) {
      const c = function (cls) {
        return tr.querySelector("." + cls);
      };
      cases.push({
        id: "C" + (i + 1),
        name: c("lc-name").value,
        type: c("lc-type").value,
        V_kN: parseNum(c("lc-V").value, false) || 0,
        Hx_kN: parseNum(c("lc-Hx").value, false) || 0,
        Hy_kN: parseNum(c("lc-Hy").value, false) || 0,
        Mx_kNm: parseNum(c("lc-Mx").value, false) || 0,
        My_kNm: parseNum(c("lc-My").value, false) || 0,
      });
    });
    return cases;
  }

  function readOmittedIds() {
    const raw = $("omittedIds").value || "";
    return raw.split(/[,，\s]+/).map(function (s) {
      return s.trim();
    }).filter(Boolean);
  }

  function readPileOverrides() {
    const body = $("pileOverrideBody");
    if (!body) return {};
    const out = {};
    body.querySelectorAll("tr").forEach(function (tr) {
      const id = tr.getAttribute("data-id");
      if (!id) return;
      const rec = {};
      function val(cls) {
        const el = tr.querySelector("." + cls);
        return el ? parseNum(el.value, true) : null;
      }
      const L = val("po-L");
      const D = val("po-D");
      const th = val("po-th");
      const az = val("po-az");
      if (L != null && L > 0) rec.length_m = L;
      if (D != null && D > 0) rec.diameter_m = D;
      if (th != null && Number.isFinite(th)) rec.inclination_deg = th;
      if (az != null && Number.isFinite(az)) rec.azim_deg = az;
      if (Object.keys(rec).length) out[id] = rec;
    });
    return out;
  }

  function fillPileOverrideTable(project) {
    const body = $("pileOverrideBody");
    if (!body || !PF.calc || !PF.calc.arrangement) return;
    const spec = (project && project.pileSpec) || {};
    const arr = (project && project.arrangement) || {};
    const nodes = PF.calc.arrangement.nodes(
      arr.rows,
      arr.cols,
      arr.spacingX_m,
      arr.spacingY_m,
      arr.omittedIds
    );
    const ov = arr.specOverrides || {};
    const arrDef = Object.assign({}, arr, { specOverrides: {} });
    body.innerHTML = "";
    nodes.forEach(function (node) {
      const def = PF.calc.arrangement.instance(node, spec, arrDef);
      const o = ov[node.id] || {};
      const tr = document.createElement("tr");
      tr.setAttribute("data-id", node.id);
      function cell(cls, val, ph, step) {
        const show = val != null && Number.isFinite(Number(val)) ? val : "";
        return (
          '<td><input type="number" class="' +
          cls +
          '" value="' +
          show +
          '" placeholder="' +
          ph +
          '" step="' +
          step +
          '" /></td>'
        );
      }
      tr.innerHTML =
        "<td>" +
        escapeHtml(node.id) +
        "</td>" +
        '<td class="num">' +
        PF.format.num(node.x, 2) +
        "</td>" +
        '<td class="num">' +
        PF.format.num(node.y, 2) +
        "</td>" +
        cell("po-L", o.length_m, def.length_m, 0.1) +
        cell("po-D", o.diameter_m, def.diameter_m, 0.05) +
        cell("po-th", o.inclination_deg, def.inclination_deg, 0.5) +
        cell("po-az", o.azim_deg, def.azim_deg, 5);
      body.appendChild(tr);
    });
  }

  function refreshPileOverrideTable() {
    const keep = readPileOverrides();
    fillPileOverrideTable({
      pileSpec: {
        length_m: numId("length"),
        diameter_m: numId("diameter"),
      },
      arrangement: {
        rows: numId("rows"),
        cols: numId("cols"),
        spacingX_m: numId("spacingX"),
        spacingY_m: numId("spacingY"),
        inclination_deg: numId("inclination"),
        inclination_dir: $("inclinationDir") ? $("inclinationDir").value : "x",
        omittedIds: readOmittedIds(),
        specOverrides: keep,
      },
    });
  }

  function textId(id) {
    const el = $(id);
    return el ? String(el.value || "") : "";
  }

  function readProject() {
    const method = $("method").value;
    return {
      version: 1,
      meta: {
        projectName: textId("projectName"),
        bridgeName: textId("bridgeName"),
        location: textId("location"),
        author: textId("author"),
        date: textId("date"),
        notes: textId("notes"),
      },
      ground: {
        groundWaterLevel_m: numId("gwl"),
        groundType: $("groundType").value,
        khL1: numId("khL1"),
        khL2t1: numId("khL2t1"),
        khL2t2: numId("khL2t2"),
        layers: readLayers(),
      },
      pileSpec: {
        pileType: $("pileType").value,
        method: method,
        bearingType: $("bearingType").value,
        diameter_m: numId("diameter"),
        length_m: numId("length"),
        wallThickness_mm: parseNum($("wallThickness").value, true),
        corrosionAllowance_mm: parseNum($("corrosion").value, true),
        rotaryBladeRatio: method === "rotary" ? Number($("rotaryBladeRatio").value) : null,
        innerExcavationTip: method === "inner_excavation" ? $("innerExcavationTip").value : null,
        E_kNm2: numId("E"),
        fck_Nmm2: numId("fck"),
        rebarGrade: $("rebarGrade").value,
        rebarDia_mm: numId("rebarDia"),
        rebarCount: numId("rebarCount"),
        cover_mm: numId("cover"),
        stirrupDia_mm: numId("stirrupDia"),
        stirrupPitch_mm: numId("stirrupPitch"),
        headJoint: $("headJoint").value,
        dispAllowPermanent_mm: numId("dispAllowP"),
        dispAllowSeismic_mm: numId("dispAllowS"),
      },
      footing: {
        Lx_m: numId("Lx"),
        Ly_m: numId("Ly"),
        thickness_m: numId("footingThk"),
        depthGL_m: numId("depthGL"),
        embedment_m: numId("embedment"),
      },
      arrangement: {
        rows: numId("rows"),
        cols: numId("cols"),
        spacingX_m: numId("spacingX"),
        spacingY_m: numId("spacingY"),
        inclination_deg: numId("inclination"),
        inclination_dir: $("inclinationDir") ? $("inclinationDir").value : "x",
        omittedIds: readOmittedIds(),
        specOverrides: readPileOverrides(),
      },
      loadCases: readLoadCases(),
      tableOverrides: readTableOverrides(),
    };
  }

  function tableDefaults() {
    const qd = PF.tables.qd.DEFAULTS;
    const fi = PF.tables.skinFriction.DEFAULTS;
    const sf = PF.tables.safetyFactors.DEFAULTS;
    const kh = PF.tables.khAlpha.methods.n_value;
    const cost = PF.tables.materials.unitCostYenPerM;
    return {
      ovPushLong: sf.pushLong,
      ovPushShort: sf.pushShort,
      ovPullLong: sf.pullLong,
      ovPullShort: sf.pullShort,
      ovCipSandMul: qd.cip.sand.mul,
      ovCipSandCap: qd.cip.sand.cap,
      ovCipClayMul: qd.cip.clay.mul,
      ovCipClayCap: qd.cip.clay.cap,
      ovCipGravelAdd: qd.cip.gravel.add,
      ovCipGravelMul: qd.cip.gravel.mul,
      ovCipGravelCap: qd.cip.gravel.cap,
      ovDrivenMul: qd.driven.mul,
      ovDrivenNCap: qd.driven.nCap,
      ovDrivenQdCap: qd.driven.qdCap,
      ovMilkSandMul: qd.milk.sand.mul,
      ovMilkSandCap: qd.milk.sand.cap,
      ovMilkGravelMul: qd.milk.gravel.mul,
      ovMilkGravelCap: qd.milk.gravel.cap,
      ovRot15SandMul: qd.rotary["1.5"].sand.mul,
      ovRot15SandCap: qd.rotary["1.5"].sand.cap,
      ovRot20SandMul: qd.rotary["2"].sand.mul,
      ovRot20SandCap: qd.rotary["2"].sand.cap,
      ovFiCipSandMul: fi.cip.sandMul,
      ovFiCipSandCap: fi.cip.sandCap,
      ovFiCipClayMul: fi.cip.clayMul,
      ovFiCipClayCap: fi.cip.clayCap,
      ovFiDrivenSandMul: fi.driven.sandMul,
      ovFiDrivenSandCap: fi.driven.sandCap,
      ovFiInnerSandMul: fi.inner.sandMul,
      ovFiInnerSandCap: fi.inner.sandCap,
      ovKhPerm: kh.permanent,
      ovKhSeis: kh.seismic,
      ovE0FromN: kh.e0FromN,
      ovCostCip: cost.cast_in_place_rc,
      ovCostSteel: cost.steel_pipe,
      ovCostPhc: cost.phc,
      ovCostSc: cost.sc,
      ovCostScm: cost.steel_soil_cement,
      ovCostRot: cost.rotary_steel,
    };
  }

  function fillTableDefaults() {
    const d = tableDefaults();
    Object.keys(d).forEach(function (id) {
      setVal(id, d[id]);
    });
  }

  function readTableOverrides() {
    function n(id) {
      return numId(id);
    }
    return {
      safetyFactors: {
        pushLong: n("ovPushLong"),
        pushShort: n("ovPushShort"),
        pullLong: n("ovPullLong"),
        pullShort: n("ovPullShort"),
      },
      qd: {
        cip: {
          sand: { mul: n("ovCipSandMul"), cap: n("ovCipSandCap") },
          clay: { mul: n("ovCipClayMul"), cap: n("ovCipClayCap") },
          gravel: { add: n("ovCipGravelAdd"), mul: n("ovCipGravelMul"), cap: n("ovCipGravelCap") },
        },
        driven: { mul: n("ovDrivenMul"), nCap: n("ovDrivenNCap"), qdCap: n("ovDrivenQdCap") },
        milk: {
          sand: { mul: n("ovMilkSandMul"), cap: n("ovMilkSandCap") },
          gravel: { mul: n("ovMilkGravelMul"), cap: n("ovMilkGravelCap") },
        },
        rotary: {
          "1.5": { sand: { mul: n("ovRot15SandMul"), cap: n("ovRot15SandCap") } },
          "2": { sand: { mul: n("ovRot20SandMul"), cap: n("ovRot20SandCap") } },
        },
      },
      skinFriction: {
        cip: {
          sandMul: n("ovFiCipSandMul"),
          sandCap: n("ovFiCipSandCap"),
          clayMul: n("ovFiCipClayMul"),
          clayCap: n("ovFiCipClayCap"),
        },
        driven: { sandMul: n("ovFiDrivenSandMul"), sandCap: n("ovFiDrivenSandCap") },
        inner: { sandMul: n("ovFiInnerSandMul"), sandCap: n("ovFiInnerSandCap") },
      },
      khAlpha: {
        n_value: {
          permanent: n("ovKhPerm"),
          seismic: n("ovKhSeis"),
          e0FromN: n("ovE0FromN"),
        },
      },
      unitCostYenPerM: {
        cast_in_place_rc: n("ovCostCip"),
        steel_pipe: n("ovCostSteel"),
        phc: n("ovCostPhc"),
        sc: n("ovCostSc"),
        steel_soil_cement: n("ovCostScm"),
        rotary_steel: n("ovCostRot"),
      },
    };
  }

  function writeTableOverrides(ov) {
    fillTableDefaults();
    if (!ov || typeof ov !== "object") return;
    const sf = ov.safetyFactors || {};
    if (sf.pushLong != null) setVal("ovPushLong", sf.pushLong);
    if (sf.pushShort != null) setVal("ovPushShort", sf.pushShort);
    if (sf.pullLong != null) setVal("ovPullLong", sf.pullLong);
    if (sf.pullShort != null) setVal("ovPullShort", sf.pullShort);
    const qd = ov.qd || {};
    const cip = qd.cip || {};
    if (cip.sand) {
      if (cip.sand.mul != null) setVal("ovCipSandMul", cip.sand.mul);
      if (cip.sand.cap != null) setVal("ovCipSandCap", cip.sand.cap);
    }
    if (cip.clay) {
      if (cip.clay.mul != null) setVal("ovCipClayMul", cip.clay.mul);
      if (cip.clay.cap != null) setVal("ovCipClayCap", cip.clay.cap);
    }
    if (cip.gravel) {
      if (cip.gravel.add != null) setVal("ovCipGravelAdd", cip.gravel.add);
      if (cip.gravel.mul != null) setVal("ovCipGravelMul", cip.gravel.mul);
      if (cip.gravel.cap != null) setVal("ovCipGravelCap", cip.gravel.cap);
    }
    if (qd.driven) {
      if (qd.driven.mul != null) setVal("ovDrivenMul", qd.driven.mul);
      if (qd.driven.nCap != null) setVal("ovDrivenNCap", qd.driven.nCap);
      if (qd.driven.qdCap != null) setVal("ovDrivenQdCap", qd.driven.qdCap);
    }
    const milk = qd.milk || {};
    if (milk.sand) {
      if (milk.sand.mul != null) setVal("ovMilkSandMul", milk.sand.mul);
      if (milk.sand.cap != null) setVal("ovMilkSandCap", milk.sand.cap);
    }
    if (milk.gravel) {
      if (milk.gravel.mul != null) setVal("ovMilkGravelMul", milk.gravel.mul);
      if (milk.gravel.cap != null) setVal("ovMilkGravelCap", milk.gravel.cap);
    }
    const rot = qd.rotary || {};
    if (rot["1.5"] && rot["1.5"].sand) {
      if (rot["1.5"].sand.mul != null) setVal("ovRot15SandMul", rot["1.5"].sand.mul);
      if (rot["1.5"].sand.cap != null) setVal("ovRot15SandCap", rot["1.5"].sand.cap);
    }
    if (rot["2"] && rot["2"].sand) {
      if (rot["2"].sand.mul != null) setVal("ovRot20SandMul", rot["2"].sand.mul);
      if (rot["2"].sand.cap != null) setVal("ovRot20SandCap", rot["2"].sand.cap);
    }
    const fi = ov.skinFriction || {};
    if (fi.cip) {
      if (fi.cip.sandMul != null) setVal("ovFiCipSandMul", fi.cip.sandMul);
      if (fi.cip.sandCap != null) setVal("ovFiCipSandCap", fi.cip.sandCap);
      if (fi.cip.clayMul != null) setVal("ovFiCipClayMul", fi.cip.clayMul);
      if (fi.cip.clayCap != null) setVal("ovFiCipClayCap", fi.cip.clayCap);
    }
    if (fi.driven) {
      if (fi.driven.sandMul != null) setVal("ovFiDrivenSandMul", fi.driven.sandMul);
      if (fi.driven.sandCap != null) setVal("ovFiDrivenSandCap", fi.driven.sandCap);
    }
    if (fi.inner) {
      if (fi.inner.sandMul != null) setVal("ovFiInnerSandMul", fi.inner.sandMul);
      if (fi.inner.sandCap != null) setVal("ovFiInnerSandCap", fi.inner.sandCap);
    }
    const kh = (ov.khAlpha && (ov.khAlpha.n_value || ov.khAlpha)) || {};
    if (kh.permanent != null) setVal("ovKhPerm", kh.permanent);
    if (kh.seismic != null) setVal("ovKhSeis", kh.seismic);
    if (kh.e0FromN != null) setVal("ovE0FromN", kh.e0FromN);
    const cost = ov.unitCostYenPerM || {};
    if (cost.cast_in_place_rc != null) setVal("ovCostCip", cost.cast_in_place_rc);
    if (cost.steel_pipe != null) setVal("ovCostSteel", cost.steel_pipe);
    if (cost.phc != null) setVal("ovCostPhc", cost.phc);
    if (cost.sc != null) setVal("ovCostSc", cost.sc);
    if (cost.steel_soil_cement != null) setVal("ovCostScm", cost.steel_soil_cement);
    if (cost.rotary_steel != null) setVal("ovCostRot", cost.rotary_steel);
  }

  function setVal(id, value) {
    const el = $(id);
    if (!el) return;
    if (value == null || (typeof value === "number" && !Number.isFinite(value))) {
      el.value = "";
      return;
    }
    el.value = String(value);
  }

  function writeProject(obj) {
    const p = obj && obj.data && !obj.ground ? obj.data : obj;
    if (!p || typeof p !== "object") return;
    const meta = p.meta || {};
    const ground = p.ground || {};
    const spec = p.pileSpec || {};
    const footing = p.footing || {};
    const arr = p.arrangement || {};

    setVal("projectName", meta.projectName);
    setVal("author", meta.author);
    setVal("date", meta.date);
    setVal("bridgeName", meta.bridgeName);
    setVal("location", meta.location);
    setVal("notes", meta.notes);

    setVal("gwl", ground.groundWaterLevel_m);
    setVal("groundType", ground.groundType);
    setVal("khL1", ground.khL1);
    setVal("khL2t1", ground.khL2t1);
    setVal("khL2t2", ground.khL2t2);

    const layerBody = $("layerBody");
    layerBody.innerHTML = "";
    (ground.layers || []).forEach(function (layer) {
      addLayerRow(layer);
    });
    if (!layerBody.querySelector("tr")) addLayerRow();

    setVal("pileType", spec.pileType);
    fillMethodOptions();
    setVal("method", spec.method);
    updateSpecVisibility();
    setVal("bearingType", spec.bearingType);
    setVal("diameter", spec.diameter_m);
    setVal("length", spec.length_m);
    setVal("wallThickness", spec.wallThickness_mm);
    setVal("corrosion", spec.corrosionAllowance_mm);
    if (spec.rotaryBladeRatio != null) {
      const r = Number(spec.rotaryBladeRatio);
      setVal("rotaryBladeRatio", r === 2 ? "2.0" : spec.rotaryBladeRatio);
    }
    if (spec.innerExcavationTip) setVal("innerExcavationTip", spec.innerExcavationTip);
    setVal("E", spec.E_kNm2);
    setVal("fck", spec.fck_Nmm2);
    setVal("rebarGrade", spec.rebarGrade);
    setVal("rebarDia", spec.rebarDia_mm);
    setVal("rebarCount", spec.rebarCount);
    setVal("cover", spec.cover_mm);
    setVal("stirrupDia", spec.stirrupDia_mm);
    setVal("stirrupPitch", spec.stirrupPitch_mm);
    setVal("headJoint", spec.headJoint);
    setVal("dispAllowP", spec.dispAllowPermanent_mm);
    setVal("dispAllowS", spec.dispAllowSeismic_mm);

    setVal("Lx", footing.Lx_m);
    setVal("Ly", footing.Ly_m);
    setVal("footingThk", footing.thickness_m);
    setVal("depthGL", footing.depthGL_m);
    setVal("embedment", footing.embedment_m);

    setVal("rows", arr.rows);
    setVal("cols", arr.cols);
    setVal("spacingX", arr.spacingX_m);
    setVal("spacingY", arr.spacingY_m);
    setVal("inclination", arr.inclination_deg);
    if ($("inclinationDir")) setVal("inclinationDir", arr.inclination_dir || "x");
    setVal("omittedIds", (arr.omittedIds || []).join(", "));
    fillPileOverrideTable(p);

    const loadBody = $("loadBody");
    loadBody.innerHTML = "";
    (p.loadCases || []).forEach(function (lc) {
      addLoadRow(lc);
    });
    if (!loadBody.querySelector("tr")) addLoadRow();

    writeTableOverrides(p.tableOverrides);
  }

  function fillPresetSelects() {
    const sel = $("presetBuiltin");
    if (!sel || !PF.presets) return;
    sel.innerHTML = (PF.presets.builtin || []).map(function (p) {
      return '<option value="' + escapeHtml(p.id || "") + '">' + escapeHtml(p.name || p.id || "プリセット") + "</option>";
    }).join("");
    refreshSavedSelect();
  }

  function refreshSavedSelect() {
    const sel = $("presetSaved");
    if (!sel || !PF.presets || typeof PF.presets.loadAll !== "function") return;
    const list = PF.presets.loadAll() || [];
    const cur = sel.value;
    sel.innerHTML =
      '<option value="">（なし）</option>' +
      list.map(function (c) {
        return '<option value="' + escapeHtml(c.name) + '">' + escapeHtml(c.name) + "</option>";
      }).join("");
    if (cur && list.some(function (c) { return c.name === cur; })) sel.value = cur;
  }

  function findBuiltin(id) {
    const list = (PF.presets && PF.presets.builtin) || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function findSaved(name) {
    const list = (PF.presets && PF.presets.loadAll()) || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].name === name) return list[i];
    }
    return null;
  }

  function applyProjectData(obj) {
    writeProject(obj);
    recalc();
  }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function mm(m) {
    return PF.format.num(Number(m) * 1000, 2);
  }

  function axialOk(bearing, P) {
    if (!bearing) return null;
    if (P >= 0) {
      if (!bearing.raApplicable || bearing.ra == null) return null;
      const pn = bearing.nsfApplied ? Number(bearing.pn) || 0 : 0;
      return P + pn <= bearing.ra + 1e-9;
    }
    if (!bearing.ptaApplicable || bearing.pta == null) return null;
    return Math.abs(P) <= bearing.pta + 1e-9;
  }

  function renderStability(result) {
    const F = PF.format;
    const parts = [];
    const sp = result.spacing;
    const lay = result.layout || {};
    const emb = lay.embedment || {};
    const ed = lay.edge || {};
    parts.push('<div class="panel">');
    parts.push("<h2>配置チェック（参考）</h2>");
    parts.push(
      '<p class="result-kv">最小中心間隔 / D = ' +
        F.num(sp.ratio, 2) +
        " （閾値 " +
        F.num(sp.threshold, 2) +
        "） " +
        badge(sp.ok) +
        "</p>"
    );
    parts.push(
      '<p class="result-kv">支持層根入れ = ' +
        F.num(emb.into_m, 2) +
        " m（必要 " +
        F.num(emb.required_m, 2) +
        " m、" +
        escapeHtml(emb.layerName || "—") +
        "） " +
        badge(emb.ok) +
        "</p>"
    );
    if (ed.skipped) {
      parts.push('<p class="result-kv">フーチング縁端距離：寸法不足のため判定なし</p>');
    } else {
      parts.push(
        '<p class="result-kv">縁端距離（最小） = ' +
          F.num(ed.minClear_m, 2) +
          " m（必要 " +
          F.num(ed.required_m, 2) +
          " m = " +
          F.num(ed.requiredRatio, 1) +
          "D） " +
          badge(ed.ok) +
          "</p>"
      );
    }
    parts.push("</div>");

    const sum = PF.calc.summary
      ? (PF.calc.summary.listing ? PF.calc.summary.listing(result) : PF.calc.summary.evaluate(result))
      : null;
    if (sum) {
      parts.push('<div class="panel">');
      parts.push("<h2>総括</h2>");
      parts.push(
        '<p class="result-kv">全体判定 ' +
          badge(sum.ok) +
          "　（— は対象外。配置警告も判定に含む。変位法は 6 自由度）</p>"
      );
      parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>ケース</th><th>押込み</th><th>引抜き</th><th>変位</th><th>断面</th><th>杭頭</th><th>ケース計</th>"
      );
      parts.push("</tr></thead><tbody>");
      sum.cases.forEach(function (row) {
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(row.name || row.id) + "</td>");
        parts.push("<td>" + badge(row.bearing) + "</td>");
        parts.push("<td>" + badge(row.pullout) + "</td>");
        parts.push("<td>" + badge(row.displacement) + "</td>");
        parts.push("<td>" + badge(row.section) + "</td>");
        parts.push("<td>" + badge(row.pileHead) + "</td>");
        parts.push("<td>" + badge(row.ok) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
      if (sum.rows && sum.rows.length) {
        parts.push("  <h3>基礎杭計算結果一覧</h3>");
        parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
        parts.push(
          "<th>ケース</th><th>V</th><th>Hx</th><th>Hy</th><th>δx [mm]</th><th>δy [mm]</th><th>δf [mm]</th><th>許容</th><th>Pmax</th><th>Pmax+Pn</th><th>Ra</th><th>Pmin</th><th>Pta</th><th>判定</th>"
        );
        parts.push("</tr></thead><tbody>");
        sum.rows.forEach(function (row) {
          parts.push("<tr>");
          parts.push("<td>" + escapeHtml(row.name) + "</td>");
          parts.push('<td class="num">' + F.num(row.V, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.Hx, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.Hy, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.ux_mm, 2) + "</td>");
          parts.push('<td class="num">' + F.num(row.uy_mm, 2) + "</td>");
          parts.push('<td class="num">' + F.num(row.df_mm, 2) + "</td>");
          parts.push('<td class="num">' + F.num(row.allow_mm, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.Pmax, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.PmaxPn, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.ra, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.Pmin, 1) + "</td>");
          parts.push('<td class="num">' + F.num(row.pta, 1) + "</td>");
          parts.push("<td>" + badge(row.ok) + "</td>");
          parts.push("</tr>");
        });
        parts.push("</tbody></table></div>");
      }
      parts.push('<p class="result-kv">');
      parts.push("<span>間隔 " + badge(sum.layout.spacing) + "</span>");
      parts.push("<span>根入れ " + badge(sum.layout.embedment) + "</span>");
      parts.push("<span>縁端 " + badge(sum.layout.edge) + "</span>");
      parts.push("<span>配置計 " + badge(sum.layout.ok) + "</span>");
      parts.push("</p>");
      parts.push("</div>");
    }

    result.cases.forEach(function (c) {
      const lc = c.loadCase;
      const b = c.bearing;
      parts.push('<div class="panel">');
      parts.push("<h2>" + escapeHtml(lc.name || lc.id) + "（" + (LOAD_TYPE_LABELS[lc.type] || lc.type) + "）</h2>");
      if (isL2(lc.type) || !b.raApplicable) {
        parts.push('<p class="result-kv">L2 は許容支持力の対象外</p>');
      } else {
        parts.push(
          '<p class="result-kv"><span>Ra = ' +
            F.num(b.ra, 1) +
            " kN</span><span>Pta = " +
            F.num(b.pta, 1) +
            " kN</span></p>"
        );
      }
      if (b.nsfApplied) {
        parts.push(
          '<p class="result-kv"><span>負の周面摩擦 Pn（参考） = ' +
            F.num(b.pn, 1) +
            " kN</span><span>中立点 GL-" +
            F.num(b.nsfNeutral_m, 2) +
            " m</span><span>押込み判定は P+Pn</span></p>"
        );
      }
      if (c.springs) {
        parts.push(
          '<p class="result-kv"><span>kH = ' +
            F.num(c.springs.kH, 0) +
            " kN/m³</span><span>β = " +
            F.num(c.springs.beta, 4) +
            " m⁻¹</span><span>BH = " +
            F.num(c.springs.BH, 3) +
            " m</span><span>1/β = " +
            F.num(c.springs.oneBeta, 2) +
            " m</span></p>"
        );
      }
      if (c.displacement) {
        parts.push(
          '<p class="result-kv"><span>δx = ' +
            F.num(c.displacement.ux_mm, 2) +
            " mm</span><span>δy = " +
            F.num(c.displacement.uy_mm, 2) +
            " mm</span><span>δz = " +
            F.num(c.displacement.uz_mm, 2) +
            " mm</span></p>"
        );
        parts.push(
          '<p class="result-kv"><span>θx = ' +
            F.num(c.displacement.rx, 6) +
            " rad</span><span>θy = " +
            F.num(c.displacement.ry, 6) +
            " rad</span><span>θz = " +
            F.num(c.displacement.rz, 6) +
            " rad</span></p>"
        );
      } else {
        parts.push(
          '<p class="result-kv"><span>δv = ' +
            mm(c.dispX.dv) +
            " mm</span><span>δh,x = " +
            mm(c.dispX.dh) +
            " mm</span><span>αx = " +
            F.num(c.dispX.rotation, 6) +
            " rad</span></p>"
        );
        parts.push(
          '<p class="result-kv"><span>δh,y = ' +
            mm(c.dispY.dh) +
            " mm</span><span>αy = " +
            F.num(c.dispY.rotation, 6) +
            " rad</span></p>"
        );
      }
      if (c.displacement) {
        parts.push(
          '<p class="result-kv"><span>δf = ' +
            F.num(c.displacement.dh_mm, 2) +
            " mm</span><span>許容 " +
            F.num(c.displacement.allow_mm, 1) +
            " mm</span> " +
            badge(c.displacement.ok) +
            "</p>"
        );
      }
      parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>杭</th><th>L [m]</th><th>傾斜</th><th>P [kN]</th><th>P+Pn [kN]</th><th>Hx</th><th>Hy</th><th>H</th><th>Mx</th><th>My</th><th>M</th><th>δv [mm]</th><th>軸力</th>"
      );
      parts.push("</tr></thead><tbody>");
      c.piles.forEach(function (p) {
        const dv = p.dv != null ? p.dv : p.xDir ? p.xDir.dv : 0;
        const sel = viewCaseId === lc.id && viewPileId === p.id ? " is-selected" : "";
        parts.push(
          '<tr class="pick-row' +
            sel +
            '" data-case="' +
            escapeHtml(lc.id) +
            '" data-pile="' +
            escapeHtml(p.id) +
            '">'
        );
        parts.push("<td>" + escapeHtml(p.id) + "</td>");
        parts.push('<td class="num">' + F.num(p.length_m, 2) + "</td>");
        parts.push(
          '<td class="num">' +
            F.num(p.inclination_deg, 1) +
            (Number(p.inclination_deg) ? "°/" + F.num(p.azim_deg, 0) + "°" : "") +
            "</td>"
        );
        const bp = p.bearing || b;
        const pn = bp.nsfApplied && p.P >= 0 ? Number(bp.pn) || 0 : 0;
        parts.push('<td class="num">' + F.num(p.P, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.P + pn, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.Hx, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.Hy, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.H, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.Mx, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.My, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.M, 1) + "</td>");
        parts.push('<td class="num">' + mm(dv) + "</td>");
        parts.push("<td>" + badge(axialOk(bp, p.P)) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
      if (c.flags && c.flags.length) {
        parts.push('<ul class="flag-list">');
        c.flags.forEach(function (f) {
          parts.push("<li>" + escapeHtml(f) + "</li>");
        });
        parts.push("</ul>");
      }
      parts.push("</div>");
    });
    $("stabilityOut").innerHTML = parts.join("");
  }

  function renderSection(result) {
    const F = PF.format;
    const parts = [];
    result.cases.forEach(function (c) {
      const lc = c.loadCase;
      parts.push('<div class="panel">');
      parts.push("<h2>" + escapeHtml(lc.name || lc.id) + "（" + (LOAD_TYPE_LABELS[lc.type] || lc.type) + "）</h2>");
      parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>杭</th><th>σc</th><th>σca</th><th>コンクリート</th><th>σs</th><th>σsa</th><th>鉄筋</th><th>杭頭押抜き</th><th>杭頭支圧</th>"
      );
      parts.push("</tr></thead><tbody>");
      c.piles.forEach(function (p) {
        const s = p.section || {};
        const h = p.pileHead || {};
        const sel = viewCaseId === lc.id && viewPileId === p.id ? " is-selected" : "";
        parts.push(
          '<tr class="pick-row' +
            sel +
            '" data-case="' +
            escapeHtml(lc.id) +
            '" data-pile="' +
            escapeHtml(p.id) +
            '">'
        );
        parts.push("<td>" + escapeHtml(p.id) + "</td>");
        parts.push('<td class="num">' + F.num(s.sigma_c, 2) + "</td>");
        parts.push('<td class="num">' + F.num(s.sigma_ca, 2) + "</td>");
        parts.push("<td>" + (s.checkApplicable ? badge(s.ok_c) : "—") + "</td>");
        parts.push('<td class="num">' + F.num(s.sigma_s, 1) + "</td>");
        parts.push('<td class="num">' + F.num(s.sigma_sa, 1) + "</td>");
        parts.push("<td>" + (s.checkApplicable && s.ok_s != null ? badge(s.ok_s) : "—") + "</td>");
        if (h.skipped) {
          parts.push('<td colspan="2">' + escapeHtml(h.reason || "杭頭照査なし") + "</td>");
        } else {
          parts.push("<td>" + badge(h.ok_punch) + "</td>");
          parts.push("<td>" + badge(h.ok_bearing) + "</td>");
        }
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
      const first = c.piles[0];
      if (first) {
        const s = first.section || {};
        const h = first.pileHead || {};
        const notes = [];
        (s.flags || []).forEach(function (f) {
          notes.push(f);
        });
        (h.flags || []).forEach(function (f) {
          notes.push(f);
        });
        if (notes.length) {
          parts.push('<ul class="flag-list">');
          notes.forEach(function (f) {
            parts.push("<li>" + escapeHtml(f) + "</li>");
          });
          parts.push("</ul>");
        }
      }
      parts.push("</div>");
    });
    $("sectionOut").innerHTML = parts.join("");
  }

  function renderCompare(result) {
    const out = $("compareOut");
    const F = PF.format;
    let cmp = { rows: [], note: "概算であり正式積算ではない" };
    const input = (result && result.project) || readProject();
    try {
      cmp = PF.calc.compare.run(input) || cmp;
    } catch (e) {
      cmp = { rows: [], note: e.message || String(e) };
    }
    const note = cmp.note || "概算であり正式積算ではない";
    const parts = [];
    parts.push('<div class="panel">');
    parts.push("<h2>形式比較</h2>");
    parts.push(
      '<p class="disclaimer-banner" style="border:1px solid #f0d78c;border-radius:6px;font-weight:700;">' +
        escapeHtml(note) +
        "</p>"
    );
    parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
    parts.push("<th>杭種</th><th>施工法</th><th>常時 Ra (kN)</th><th>概算 (円)</th><th>注記</th>");
    parts.push("</tr></thead><tbody>");
    (cmp.rows || []).forEach(function (row) {
      const pileLabel = PILE_TYPE_LABELS[row.pileType] || row.name || row.pileType;
      const methodLabel = METHOD_LABELS[row.method] || row.method;
      const notes = [row.note].concat(row.flags || []).filter(Boolean);
      parts.push("<tr>");
      parts.push("<td>" + escapeHtml(pileLabel) + "</td>");
      parts.push("<td>" + escapeHtml(methodLabel) + "</td>");
      parts.push('<td class="num">' + F.num(row.raPermanent, 1) + "</td>");
      parts.push('<td class="num">' + F.num(row.costYen, 0) + "</td>");
      parts.push("<td>" + escapeHtml(notes.join(" / ")) + "</td>");
      parts.push("</tr>");
    });
    parts.push("</tbody></table></div>");
    parts.push("</div>");
    out.innerHTML = parts.join("");
  }

  function renderTrial(trial) {
    const out = $("trialOut");
    if (!out) return;
    if (!trial) {
      out.innerHTML = "";
      return;
    }
    const F = PF.format;
    const parts = [];
    parts.push("<h3>" + (trial.kind === "count" ? "本数試算" : "径試算") + "</h3>");
    parts.push('<p class="field-hint">' + escapeHtml(trial.note || "") + "</p>");
    if (trial.recommended) {
      parts.push(
        '<p class="result-kv">推奨（P+Pn が Ra 以内の最小規模）: ' +
          escapeHtml(trial.recommended.label) +
          "　" +
          badge(true) +
          "</p>"
      );
    } else {
      parts.push('<p class="result-kv">この範囲では Ra に収まる案はありません ' + badge(false) + "</p>");
    }
    parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
    parts.push(
      "<th>案</th><th>D [m]</th><th>配置</th><th>本数</th><th>Ra [kN]</th><th>最大 P+Pn [kN]</th><th>押込み</th><th>間隔</th><th>根入れ</th><th>縁端</th><th>概算 [円]</th><th></th>"
    );
    parts.push("</tr></thead><tbody>");
    (trial.rows || []).forEach(function (row) {
      const rec = trial.recommended && row.label === trial.recommended.label;
      parts.push("<tr" + (rec ? ' class="is-selected"' : "") + ">");
      parts.push("<td>" + escapeHtml(row.label) + "</td>");
      parts.push('<td class="num">' + F.num(row.diameter_m, 2) + "</td>");
      parts.push("<td>" + F.num(row.rows, 0) + "×" + F.num(row.cols, 0) + "</td>");
      parts.push('<td class="num">' + F.num(row.pileCount, 0) + "</td>");
      parts.push('<td class="num">' + F.num(row.ra, 1) + "</td>");
      parts.push('<td class="num">' + F.num(row.maxPpn, 1) + "</td>");
      parts.push("<td>" + (row.error ? escapeHtml(row.error) : badge(row.pushOk)) + "</td>");
      parts.push("<td>" + badge(row.spacingOk) + "</td>");
      parts.push("<td>" + badge(row.embedmentOk) + "</td>");
      parts.push("<td>" + badge(row.edgeOk) + "</td>");
      parts.push('<td class="num">' + F.num(row.costYen, 0) + "</td>");
      parts.push(
        '<td><button type="button" class="secondary trial-apply" data-d="' +
          row.diameter_m +
          '" data-rows="' +
          row.rows +
          '" data-cols="' +
          row.cols +
          '" data-kind="' +
          escapeHtml(trial.kind) +
          '">採用</button></td>'
      );
      parts.push("</tr>");
    });
    parts.push("</tbody></table></div>");
    out.innerHTML = parts.join("");
  }

  function renderReport(result) {
    PF.report.render($("reportRoot"), result);
  }

  function clearCanvas(id) {
    const c = $(id);
    if (!c || typeof c.getContext !== "function") return;
    const ctx = c.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
  }

  function clearResults() {
    $("stabilityOut").innerHTML = "";
    $("sectionOut").innerHTML = "";
    $("compareOut").innerHTML = "";
    $("reportRoot").innerHTML = "";
    clearCanvas("soilLog");
    clearCanvas("arrCanvas");
    clearCanvas("mDiagram");
  }

  function renderDrawings(result) {
    if (!result || !result.project) return;
    const project = result.project;
    const ground = project.ground || {};
    const footing = project.footing || {};
    const spec = project.pileSpec || {};
    const arr = project.arrangement || {};
    const layers = PF.calc.soil.buildLayers(ground.layers);
    const head = footing.depthGL_m;
    let tip = Number(head) + Number(spec.length_m);
    (result.instances || []).forEach(function (inst) {
      const c = Math.cos(((Number(inst.inclination_deg) || 0) * Math.PI) / 180);
      const t = Number(head) + Number(inst.length_m) * (c > 1e-6 ? c : 1e-6);
      if (t > tip) tip = t;
    });

    if (PF.draw.soilLog && typeof PF.draw.soilLog.render === "function") {
      PF.draw.soilLog.render($("soilLog"), {
        layers: layers,
        gwl_m: ground.groundWaterLevel_m,
        headDepth_m: head,
        tipDepth_m: tip,
      });
    }

    if (PF.draw.arrangement && typeof PF.draw.arrangement.render === "function") {
      PF.draw.arrangement.render($("arrCanvas"), {
        footing: footing,
        nodes: result.instances || result.nodes,
        omittedIds: arr.omittedIds,
        diameter_m: spec.diameter_m,
        rows: arr.rows,
        cols: arr.cols,
        spacingX_m: arr.spacingX_m,
        spacingY_m: arr.spacingY_m,
        selectedId: viewPileId,
      });
    }

    const cSel = selectedCase(result);
    const pSel = selectedPile(cSel);
    const pts = pSel && pSel.chang && pSel.chang.points;
    const qty = $("viewQty") ? $("viewQty").value : "M";
    if (PF.draw.diagrams && typeof PF.draw.diagrams.render === "function") {
      const el = $("mDiagram");
      if (el) PF.draw.diagrams.render(el, { points: pts || [], quantity: qty });
    }
    const hint = $("diagramHint");
    if (hint) {
      const caseName = cSel && cSel.loadCase ? cSel.loadCase.name || cSel.loadCase.id : "—";
      const pileName = pSel ? pSel.id : "—";
      const qtyLabel = qty === "S" ? "せん断力 S" : qty === "y" ? "変位 y" : "曲げモーメント M";
      hint.textContent = caseName + " / " + pileName + " の Chang 法（" + qtyLabel + "）。深度は下向き。";
    }
  }

  function selectedCase(result) {
    const cases = (result && result.cases) || [];
    for (let i = 0; i < cases.length; i++) {
      if (cases[i].loadCase.id === viewCaseId) return cases[i];
    }
    return cases[0] || null;
  }

  function selectedPile(c) {
    const piles = (c && c.piles) || [];
    for (let i = 0; i < piles.length; i++) {
      if (piles[i].id === viewPileId) return piles[i];
    }
    return piles[0] || null;
  }

  function syncViewFromResult(result) {
    const cases = (result && result.cases) || [];
    if (!cases.some(function (c) { return c.loadCase.id === viewCaseId; })) {
      viewCaseId = cases[0] ? cases[0].loadCase.id : "";
    }
    const c = selectedCase(result);
    const piles = (c && c.piles) || [];
    if (!piles.some(function (p) { return p.id === viewPileId; })) {
      viewPileId = piles[0] ? piles[0].id : "";
    }
    const caseSel = $("viewCase");
    const pileSel = $("viewPile");
    if (caseSel) {
      caseSel.innerHTML = cases
        .map(function (cs) {
          const lc = cs.loadCase;
          return '<option value="' + escapeHtml(lc.id) + '">' + escapeHtml(lc.name || lc.id) + "</option>";
        })
        .join("");
      caseSel.value = viewCaseId;
    }
    if (pileSel) {
      pileSel.innerHTML = piles
        .map(function (p) {
          return '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.id) + "</option>";
        })
        .join("");
      pileSel.value = viewPileId;
    }
  }

  function applyViewSelection() {
    if (!last) return;
    if ($("viewCase")) viewCaseId = $("viewCase").value;
    if ($("viewPile")) viewPileId = $("viewPile").value;
    syncViewFromResult(last);
    renderDrawings(last);
    document.querySelectorAll(".pick-row").forEach(function (tr) {
      const on = tr.getAttribute("data-case") === viewCaseId && tr.getAttribute("data-pile") === viewPileId;
      tr.classList.toggle("is-selected", on);
    });
  }

  function recalc() {
    const err = $("calcError");
    try {
      last = PF.calc.design.run(readProject());
      err.hidden = true;
      err.textContent = "";
      syncViewFromResult(last);
      renderStability(last);
      renderSection(last);
      renderCompare(last);
      renderReport(last);
      renderDrawings(last);
    } catch (e) {
      last = null;
      err.hidden = false;
      err.textContent = e.message || String(e);
      clearResults();
      renderCompare(null);
    }
  }

  const PRESET_IDS = {
    presetBuiltin: true,
    presetSaved: true,
    saveCaseName: true,
    importFile: true,
    viewCase: true,
    viewPile: true,
    viewQty: true,
  };

  function onFieldEvent(e) {
    const t = e.target;
    if (!t) return;
    if (t.closest && t.closest(".tabs")) return;
    if (PRESET_IDS[t.id]) return;
    if (t.id === "pileType") {
      fillMethodOptions();
      updateSpecVisibility();
      maybeDefaultE();
    } else if (t.id === "method") {
      updateSpecVisibility();
    }
    const GRID_IDS = {
      rows: true,
      cols: true,
      spacingX: true,
      spacingY: true,
      omittedIds: true,
      inclination: true,
      inclinationDir: true,
      length: true,
      diameter: true,
    };
    if (GRID_IDS[t.id]) refreshPileOverrideTable();
    recalc();
  }

  function init() {
    fillMethodOptions();
    updateSpecVisibility();
    fillTableDefaults();
    fillPresetSelects();
    refreshPileOverrideTable();

    document.querySelectorAll(".tabs button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        showTab(btn.getAttribute("data-tab"));
      });
    });

    $("printReport").addEventListener("click", function () {
      window.print();
    });

    $("btnApplyPreset").addEventListener("click", function () {
      const p = findBuiltin($("presetBuiltin").value);
      if (!p) return;
      applyProjectData(p.data || p);
    });

    $("btnSaveCase").addEventListener("click", function () {
      const name =
        $("saveCaseName").value.trim() ||
        textId("projectName").trim() ||
        "無題";
      PF.presets.save(name, readProject());
      $("saveCaseName").value = name;
      refreshSavedSelect();
      $("presetSaved").value = name;
    });

    $("btnLoadSaved").addEventListener("click", function () {
      const name = $("presetSaved").value;
      if (!name) {
        window.alert("保存済み条件を選んでください。");
        return;
      }
      const entry = findSaved(name);
      if (!entry) {
        window.alert("条件が見つかりません。");
        refreshSavedSelect();
        return;
      }
      applyProjectData(entry.data || entry);
      $("saveCaseName").value = entry.name || name;
    });

    $("btnDeleteSaved").addEventListener("click", function () {
      const name = $("presetSaved").value;
      if (!name) {
        window.alert("削除する条件を選んでください。");
        return;
      }
      if (!window.confirm("この保存条件を削除しますか？")) return;
      PF.presets.remove(name);
      refreshSavedSelect();
    });

    $("btnExportJson").addEventListener("click", function () {
      const name =
        $("saveCaseName").value.trim() ||
        textId("projectName").trim() ||
        "pile-foundation";
      const json = PF.presets.serialize(readProject());
      const safe = name.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 40);
      downloadText((safe || "pile-foundation") + ".json", json);
    });

    $("btnImportJson").addEventListener("click", function () {
      $("importFile").click();
    });

    $("importFile").addEventListener("change", function () {
      const file = $("importFile").files && $("importFile").files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = PF.presets.parse(String(reader.result));
          applyProjectData(parsed);
          window.alert("JSON を読み込みました。");
        } catch (err) {
          window.alert("読込に失敗しました: " + (err.message || err));
        }
        $("importFile").value = "";
      };
      reader.readAsText(file, "utf-8");
    });

    document.addEventListener("input", onFieldEvent);
    document.addEventListener("change", onFieldEvent);

    function runTrial(kind) {
      const out = $("trialOut");
      if (out) out.innerHTML = "<p class=\"field-hint\">試算中…</p>";
      try {
        const project = last && last.project ? last.project : readProject();
        const trial = kind === "count" ? PF.calc.trial.counts(project) : PF.calc.trial.diameters(project);
        renderTrial(trial);
      } catch (e) {
        if (out) out.innerHTML = "<p class=\"field-hint\">" + escapeHtml(e.message || String(e)) + "</p>";
      }
    }

    $("btnTrialD").addEventListener("click", function () {
      runTrial("diameter");
    });
    $("btnTrialN").addEventListener("click", function () {
      runTrial("count");
    });
    document.addEventListener("click", function (e) {
      const btn = e.target.closest ? e.target.closest(".trial-apply") : null;
      if (!btn) return;
      const kind = btn.getAttribute("data-kind");
      if (kind === "diameter") {
        setVal("diameter", btn.getAttribute("data-d"));
      } else {
        setVal("rows", btn.getAttribute("data-rows"));
        setVal("cols", btn.getAttribute("data-cols"));
        setVal("omittedIds", "");
        refreshPileOverrideTable();
      }
      recalc();
    });

    $("addLayer").addEventListener("click", function () {
      addLayerRow();
      recalc();
    });
    $("removeLayer").addEventListener("click", function () {
      if (removeLastRow("layerBody", 1)) recalc();
    });
    $("layerBody").addEventListener("click", function (e) {
      const btn = e.target.closest ? e.target.closest(".ly-del") : null;
      if (!btn) return;
      if ($("layerBody").querySelectorAll("tr").length <= 1) return;
      btn.closest("tr").remove();
      recalc();
    });

    $("btnResetTables").addEventListener("click", function () {
      fillTableDefaults();
      recalc();
    });

    ["viewCase", "viewPile", "viewQty"].forEach(function (id) {
      $(id).addEventListener("change", function () {
        applyViewSelection();
      });
    });

    document.addEventListener("click", function (e) {
      const tr = e.target.closest ? e.target.closest("tr.pick-row") : null;
      if (!tr || !last) return;
      viewCaseId = tr.getAttribute("data-case") || viewCaseId;
      viewPileId = tr.getAttribute("data-pile") || viewPileId;
      syncViewFromResult(last);
      applyViewSelection();
    });

    $("addCase").addEventListener("click", function () {
      addLoadRow();
      recalc();
    });
    $("removeCase").addEventListener("click", function () {
      if (removeLastRow("loadBody", 1)) recalc();
    });
    $("loadBody").addEventListener("click", function (e) {
      const btn = e.target.closest ? e.target.closest(".lc-del") : null;
      if (!btn) return;
      if ($("loadBody").querySelectorAll("tr").length <= 1) return;
      btn.closest("tr").remove();
      recalc();
    });

    recalc();
  }

  init();
})();
