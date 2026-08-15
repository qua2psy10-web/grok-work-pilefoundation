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

  function addLayerRow(data) {
    data = data || {};
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><input type="text" class="ly-name" value="' + escapeHtml(data.name || "層") + '" /></td>' +
      '<td><input type="number" class="ly-thk" value="' + (data.thickness != null ? data.thickness : 5) + '" step="0.1" min="0" /></td>' +
      '<td><select class="ly-type">' + soilTypeSelectHtml(data.soilType || "sand") + "</select></td>" +
      '<td><input type="number" class="ly-n" value="' + (data.nValue != null ? data.nValue : 10) + '" step="1" min="0" /></td>' +
      '<td><input type="number" class="ly-gamma" value="' + (data.gamma != null ? data.gamma : 18) + '" step="0.1" /></td>' +
      '<td><input type="number" class="ly-gammaSat" value="' + (data.gammaSat != null ? data.gammaSat : 20) + '" step="0.1" /></td>' +
      '<td><input type="number" class="ly-c" step="0.1" /></td>' +
      '<td><input type="number" class="ly-fc" step="0.1" /></td>' +
      '<td><input type="number" class="ly-d50" step="0.01" /></td>' +
      '<td class="center"><input type="checkbox" class="ly-liq" /></td>' +
      '<td><button type="button" class="secondary ly-del">削除</button></td>';
    $("layerBody").appendChild(tr);
  }

  function addLoadRow(data) {
    data = data || {};
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><input type="text" class="lc-name" value="' + escapeHtml(data.name || "ケース") + '" /></td>' +
      '<td><select class="lc-type">' + loadTypeSelectHtml(data.type || "permanent") + "</select></td>" +
      '<td><input type="number" class="lc-V" value="' + (data.V != null ? data.V : 0) + '" step="10" /></td>' +
      '<td><input type="number" class="lc-Hx" value="' + (data.Hx != null ? data.Hx : 0) + '" step="10" /></td>' +
      '<td><input type="number" class="lc-Hy" value="' + (data.Hy != null ? data.Hy : 0) + '" step="10" /></td>' +
      '<td><input type="number" class="lc-Mx" value="' + (data.Mx != null ? data.Mx : 0) + '" step="10" /></td>' +
      '<td><input type="number" class="lc-My" value="' + (data.My != null ? data.My : 0) + '" step="10" /></td>' +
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

  function readProject() {
    const method = $("method").value;
    return {
      version: 1,
      meta: { projectName: "", bridgeName: "", location: "", author: "", date: "", notes: "" },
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
        omittedIds: readOmittedIds(),
      },
      loadCases: readLoadCases(),
      tableOverrides: {},
    };
  }

  function mm(m) {
    return PF.format.num(Number(m) * 1000, 2);
  }

  function axialOk(bearing, P) {
    if (!bearing) return null;
    if (P >= 0) {
      if (!bearing.raApplicable || bearing.ra == null) return null;
      return P <= bearing.ra + 1e-9;
    }
    if (!bearing.ptaApplicable || bearing.pta == null) return null;
    return Math.abs(P) <= bearing.pta + 1e-9;
  }

  function renderStability(result) {
    const F = PF.format;
    const parts = [];
    const sp = result.spacing;
    parts.push('<div class="panel">');
    parts.push("<h2>杭間隔</h2>");
    parts.push(
      '<p class="result-kv">最小中心間隔 / D = ' +
        F.num(sp.ratio, 2) +
        " （閾値 " +
        F.num(sp.threshold, 2) +
        "） " +
        badge(sp.ok) +
        "</p>"
    );
    parts.push("</div>");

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
      parts.push('<div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push("<th>杭</th><th>支配</th><th>P [kN]</th><th>H [kN]</th><th>M [kNm]</th><th>δv [mm]</th><th>軸力</th>");
      parts.push("</tr></thead><tbody>");
      c.piles.forEach(function (p) {
        const dv = p.governing === "y" ? p.yDir.dv : p.xDir.dv;
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(p.id) + "</td>");
        parts.push("<td>" + escapeHtml(p.governing) + "</td>");
        parts.push('<td class="num">' + F.num(p.P, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.H, 1) + "</td>");
        parts.push('<td class="num">' + F.num(p.M, 1) + "</td>");
        parts.push('<td class="num">' + mm(dv) + "</td>");
        parts.push("<td>" + badge(axialOk(b, p.P)) + "</td>");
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
        parts.push("<tr>");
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
    const tip = Number(head) + Number(spec.length_m);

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
        nodes: result.nodes,
        omittedIds: arr.omittedIds,
        diameter_m: spec.diameter_m,
        rows: arr.rows,
        cols: arr.cols,
        spacingX_m: arr.spacingX_m,
        spacingY_m: arr.spacingY_m,
      });
    }

    const c0 = result.cases && result.cases[0];
    const p0 = c0 && c0.piles && c0.piles[0];
    const pts = p0 && p0.chang && p0.chang.points;
    if (pts && PF.draw.diagrams && typeof PF.draw.diagrams.render === "function") {
      const el = $("mDiagram");
      if (el) PF.draw.diagrams.render(el, { points: pts });
    }
  }

  function recalc() {
    const err = $("calcError");
    try {
      last = PF.calc.design.run(readProject());
      err.hidden = true;
      err.textContent = "";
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

  function onFieldEvent(e) {
    const t = e.target;
    if (!t) return;
    if (t.closest && t.closest(".tabs")) return;
    if (t.id === "pileType") {
      fillMethodOptions();
      updateSpecVisibility();
      maybeDefaultE();
    } else if (t.id === "method") {
      updateSpecVisibility();
    }
    recalc();
  }

  function init() {
    fillMethodOptions();
    updateSpecVisibility();

    document.querySelectorAll(".tabs button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        showTab(btn.getAttribute("data-tab"));
      });
    });

    $("printReport").addEventListener("click", function () {
      window.print();
    });

    document.addEventListener("input", onFieldEvent);
    document.addEventListener("change", onFieldEvent);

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
