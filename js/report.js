window.PileFoundation = window.PileFoundation || {};

window.PileFoundation.report = (function () {
  const DISCLAIMER =
    "本ツールは平成24年道路橋示方書を参照した設計補助であり、示方書の全文準拠・設計認証ソフトではない。係数は参考値で画面上書きできる。L2 および一部杭種の断面は簡易または対象外である。正式設計では適用基準の原典、道路管理者の要領、載荷試験・施工管理の適用範囲を確認すること。";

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

  const SOIL_LABELS = {
    sand: "砂",
    clay: "粘性土",
    gravel: "砂れき",
    rock: "岩",
  };

  const INCL_DIR_LABELS = {
    x: "+X",
    "-x": "−X",
    y: "+Y",
    "-y": "−Y",
    "outward-x": "外側X",
    "outward-y": "外側Y",
  };

  function inclDirLabel(dir) {
    return INCL_DIR_LABELS[dir] || "+X";
  }

  const AREA_KIND_LABELS = {
    pile: "杭断面",
    blade: "羽根投影",
    soil_cement_column: "ソイルセメント柱",
  };

  const TIP_LABELS = {
    final_blow: "最終打撃",
    cement_milk: "セメントミルク",
  };

  function F() {
    return window.PileFoundation.format;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function dash(s) {
    return s == null || s === "" ? "—" : escapeHtml(s);
  }

  function isL2(type) {
    return type === "seismic_l2_t1" || type === "seismic_l2_t2";
  }

  function isSeismic(type) {
    return type === "seismic_l1" || type === "seismic_l2_t1" || type === "seismic_l2_t2";
  }

  function caseTitle(lc) {
    lc = lc || {};
    const name = lc.name || lc.id || "ケース";
    return escapeHtml(name) + "（" + escapeHtml(LOAD_TYPE_LABELS[lc.type] || lc.type || "") + "）";
  }

  function mm(m) {
    return F().num(Number(m) * 1000, 2);
  }

  function kvRow(label, value) {
    return "<tr><th>" + escapeHtml(label) + "</th><td>" + value + "</td></tr>";
  }

  function badge(ok) {
    if (ok == null) return "—";
    const cls = ok ? "badge badge-ok" : "badge badge-ng";
    return '<span class="' + cls + '">' + F().okNg(ok) + "</span>";
  }

  function layerById(layers) {
    const map = {};
    (layers || []).forEach(function (layer) {
      map[layer.id] = layer;
    });
    return map;
  }

  function pickLiqCase(cases) {
    const list = cases || [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i].loadCase && list[i].loadCase.type;
      if (isSeismic(t)) return list[i];
    }
    return list[0] || null;
  }

  function builtLayers(project) {
    const raw = project && project.ground ? project.ground.layers : [];
    const soil = window.PileFoundation.calc && window.PileFoundation.calc.soil;
    if (soil && soil.buildLayers) return soil.buildLayers(raw);
    return raw || [];
  }

  function tipN(layers, spec, footing) {
    const soil = window.PileFoundation.calc && window.PileFoundation.calc.soil;
    if (!soil || !soil.tipAverageN) return null;
    const head = Number(footing.depthGL_m);
    const tip = head + Number(spec.length_m);
    return soil.tipAverageN(layers, tip, Number(spec.diameter_m));
  }

  function fiLookup(spec, layer) {
    const tables = window.PileFoundation.tables;
    if (!tables || !tables.skinFriction || !tables.skinFriction.fi) return null;
    const r = tables.skinFriction.fi({
      method: spec.method,
      soilType: layer.soilType,
      nValue: layer.nValue,
      cohesion: layer.cohesion_kNm2,
    });
    return r && r.fi != null ? r.fi : null;
  }

  function skinRows(layers, spec, footing, breakdown) {
    const head = Number(footing.depthGL_m);
    const L = Number(spec.length_m);
    const D = Number(spec.diameter_m);
    const tip = head + L;
    const cut = tip - D;
    const byId = {};
    (breakdown || []).forEach(function (row) {
      byId[row.layerId] = row;
    });
    const rows = [];
    (layers || []).forEach(function (layer) {
      const fullTop = Math.max(layer.depthTop, head);
      const fullBot = Math.min(layer.depthBottom, tip);
      const fullLen = Math.max(0, fullBot - fullTop);
      if (fullLen <= 0) return;
      const dedTop = Math.max(layer.depthTop, cut);
      const dedBot = Math.min(layer.depthBottom, tip);
      const deducted = Math.max(0, dedBot - dedTop);
      const counted = byId[layer.id];
      rows.push({
        layer: layer,
        fullLen: fullLen,
        countedLen: counted ? counted.length_m : 0,
        deducted: deducted,
        fi: counted ? counted.fi : fiLookup(spec, layer),
        de: counted ? counted.de : 1,
        fiUsed: counted ? counted.fiUsed : 0,
      });
    });
    return rows;
  }

  function pushUnique(list, value) {
    if (value && list.indexOf(value) === -1) list.push(value);
  }

  function collectFlags(result) {
    const flags = [];
    const sp = result.spacing || {};
    if (sp.ok === false) pushUnique(flags, "杭中心間隔が 2.5D 未満");
    (result.cases || []).forEach(function (c) {
      (c.flags || []).forEach(function (f) {
        pushUnique(flags, f);
      });
      const b = c.bearing || {};
      (b.flags || []).forEach(function (f) {
        pushUnique(flags, f);
      });
      (c.piles || []).forEach(function (p) {
        const s = p.section || {};
        const h = p.pileHead || {};
        (s.flags || []).forEach(function (f) {
          pushUnique(flags, f);
        });
        (h.flags || []).forEach(function (f) {
          pushUnique(flags, f);
        });
      });
    });
    return flags;
  }

  function metaSection(project) {
    const meta = (project && project.meta) || {};
    const ground = (project && project.ground) || {};
    const arr = (project && project.arrangement) || {};
    const footing = (project && project.footing) || {};
    const f = F();
    const omitted = (arr.omittedIds || []).map(escapeHtml).join(", ");
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>案件情報</h2>");
    parts.push('  <table class="data-table meta-table">');
    parts.push(kvRow("案件名", dash(meta.projectName)));
    parts.push(kvRow("橋梁名", dash(meta.bridgeName)));
    parts.push(kvRow("位置", dash(meta.location)));
    parts.push(kvRow("作成者", dash(meta.author)));
    parts.push(kvRow("作成日", dash(meta.date)));
    parts.push(kvRow("備考", dash(meta.notes)));
    parts.push(kvRow("地盤種別", escapeHtml((ground.groundType || "—") + " 種")));
    parts.push(kvRow("地下水位 GWL", f.num(ground.groundWaterLevel_m, 2) + " m"));
    parts.push(kvRow("kh L1", f.num(ground.khL1, 3)));
    parts.push(kvRow("kh L2 Type I", f.num(ground.khL2t1, 3)));
    parts.push(kvRow("kh L2 Type II", f.num(ground.khL2t2, 3)));
    parts.push(
      kvRow(
        "フーチング",
        "Lx=" +
          f.num(footing.Lx_m, 2) +
          " m, Ly=" +
          f.num(footing.Ly_m, 2) +
          " m, 厚さ=" +
          f.num(footing.thickness_m, 2) +
          " m, 底面深度=" +
          f.num(footing.depthGL_m, 2) +
          " m, 根入れ=" +
          f.num(footing.embedment_m, 2) +
          " m"
      )
    );
    parts.push(
      kvRow(
        "杭配置",
        f.num(arr.rows, 0) +
          " 行 × " +
          f.num(arr.cols, 0) +
          " 列、間隔 X=" +
          f.num(arr.spacingX_m, 2) +
          " m / Y=" +
          f.num(arr.spacingY_m, 2) +
          " m、傾斜 " +
          f.num(arr.inclination_deg, 1) +
          "°（" +
          inclDirLabel(arr.inclination_dir) +
          "）、中抜き " +
          (omitted || "なし")
      )
    );
    parts.push("  </table>");
    const ov = arr.specOverrides || {};
    const ovIds = Object.keys(ov);
    if (ovIds.length) {
      parts.push("  <h3>杭ごとの上書き</h3>");
      parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push("<th>杭</th><th>L [m]</th><th>D [m]</th><th>傾斜 [°]</th><th>方位 [°]</th></tr></thead><tbody>");
      ovIds.forEach(function (id) {
        const o = ov[id] || {};
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(id) + "</td>");
        parts.push('<td class="num">' + f.num(o.length_m, 2) + "</td>");
        parts.push('<td class="num">' + f.num(o.diameter_m, 2) + "</td>");
        parts.push('<td class="num">' + f.num(o.inclination_deg, 1) + "</td>");
        parts.push('<td class="num">' + f.num(o.azim_deg, 0) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
    }
    parts.push("</section>");
    return parts.join("");
  }

  function summarySection(result) {
    const S = window.PileFoundation.calc.summary;
    if (!S) return "";
    const sum = S.listing ? S.listing(result) : S.evaluate(result);
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>総括</h2>");
    parts.push('<p class="note">全体判定: ' + (sum.ok ? "OK" : sum.ok === false ? "NG" : "—") + "。— は対象外。配置警告も判定に含む。</p>");
    parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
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
    parts.push(
      '<p class="result-kv"><span>間隔 ' +
        badge(sum.layout.spacing) +
        "</span><span>根入れ " +
        badge(sum.layout.embedment) +
        "</span><span>縁端 " +
        badge(sum.layout.edge) +
        "</span></p>"
    );
    if (sum.rows && sum.rows.length) {
      const f = F();
      parts.push("  <h3>基礎杭計算結果一覧</h3>");
      parts.push('<p class="note">変位法は剛体フーチング 6 自由度（δx, δy, δz, θx, θy, θz）。P は両方向の回転を同時に考慮。</p>');
      parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>ケース</th><th>V</th><th>Hx</th><th>Hy</th><th>δx [mm]</th><th>δy [mm]</th><th>δf [mm]</th><th>Pmax</th><th>Pmax+Pn</th><th>Ra</th><th>Pmin</th><th>Pta</th><th>判定</th>"
      );
      parts.push("</tr></thead><tbody>");
      sum.rows.forEach(function (row) {
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(row.name) + "</td>");
        parts.push('<td class="num">' + f.num(row.V, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.Hx, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.Hy, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.ux_mm, 2) + "</td>");
        parts.push('<td class="num">' + f.num(row.uy_mm, 2) + "</td>");
        parts.push('<td class="num">' + f.num(row.df_mm, 2) + "</td>");
        parts.push('<td class="num">' + f.num(row.Pmax, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.PmaxPn, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.ra, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.Pmin, 1) + "</td>");
        parts.push('<td class="num">' + f.num(row.pta, 1) + "</td>");
        parts.push("<td>" + badge(row.ok) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
    }
    parts.push("</section>");
    return parts.join("");
  }

  function layoutSection(result) {
    const f = F();
    const sp = (result && result.spacing) || {};
    const lay = (result && result.layout) || {};
    const emb = lay.embedment || {};
    const ed = lay.edge || {};
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>配置チェック（参考）</h2>");
    parts.push('  <table class="data-table meta-table">');
    parts.push(
      kvRow(
        "中心間隔 / D",
        f.num(sp.ratio, 2) + "（閾値 " + f.num(sp.threshold, 2) + "） " + (sp.ok ? "OK" : "NG")
      )
    );
    parts.push(
      kvRow(
        "支持層根入れ",
        f.num(emb.into_m, 2) +
          " m（必要 " +
          f.num(emb.required_m, 2) +
          " m、" +
          (emb.layerName || "—") +
          "） " +
          (emb.ok ? "OK" : "NG")
      )
    );
    if (ed.skipped) {
      parts.push(kvRow("縁端距離", "フーチング寸法不足のため判定なし"));
    } else {
      parts.push(
        kvRow(
          "縁端距離（最小）",
          f.num(ed.minClear_m, 2) +
            " m（必要 " +
            f.num(ed.required_m, 2) +
            " m） " +
            (ed.ok ? "OK" : "NG")
        )
      );
    }
    parts.push("  </table>");
    parts.push(
      '<p class="note">計算は止めない。間隔 2.5D、根入れ 1D、縁端 1D は参考警告。</p>'
    );
    parts.push("</section>");
    return parts.join("");
  }

  function soilSection(project, liqCase, layers) {
    const f = F();
    const ground = (project && project.ground) || {};
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>地盤・液状化</h2>");
    parts.push("  <h3>土層</h3>");
    parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
    parts.push(
      "<th>層</th><th>層厚 [m]</th><th>深度 [m]</th><th>土質</th><th>N</th><th>γ</th><th>γsat</th><th>c</th><th>Fc [%]</th><th>D50 [mm]</th><th>液状化</th><th>圧密</th>"
    );
    parts.push("</tr></thead><tbody>");
    layers.forEach(function (layer) {
      parts.push("<tr>");
      parts.push("<td>" + escapeHtml(layer.name || layer.id) + "</td>");
      parts.push('<td class="num">' + f.num(layer.thickness_m, 2) + "</td>");
      parts.push(
        '<td class="num">' + f.num(layer.depthTop, 2) + "〜" + f.num(layer.depthBottom, 2) + "</td>"
      );
      parts.push("<td>" + escapeHtml(SOIL_LABELS[layer.soilType] || layer.soilType || "—") + "</td>");
      parts.push('<td class="num">' + f.num(layer.nValue, 1) + "</td>");
      parts.push('<td class="num">' + f.num(layer.gamma_kNm3, 1) + "</td>");
      parts.push('<td class="num">' + f.num(layer.gammaSat_kNm3, 1) + "</td>");
      parts.push('<td class="num">' + f.num(layer.cohesion_kNm2, 1) + "</td>");
      parts.push('<td class="num">' + f.num(layer.fc_pct, 1) + "</td>");
      parts.push('<td class="num">' + f.num(layer.d50_mm, 2) + "</td>");
      parts.push("<td>" + (layer.liquefiable ? "対象" : "—") + "</td>");
      parts.push("<td>" + (layer.consolidating ? "圧密" : "—") + "</td>");
      parts.push("</tr>");
    });
    parts.push("</tbody></table></div>");
    parts.push(
      '<p class="note">GWL = ' +
        f.num(ground.groundWaterLevel_m, 2) +
        " m、地盤種別 " +
        escapeHtml(ground.groundType || "—") +
        " 種</p>"
    );

    const liq = liqCase && liqCase.liquefaction;
    const byLayer = layerById(layers);
    parts.push("  <h3>液状化</h3>");
    if (!liq) {
      parts.push('<p class="note">液状化判定結果がありません。</p>');
    } else {
      const src = liqCase.loadCase || {};
      parts.push(
        '<p class="note">判定ケース: ' +
          caseTitle(src) +
          "（地震時ケースがあればそれを、なければ先頭ケース）</p>"
      );
      parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>層</th><th>状態</th><th>N1</th><th>Na</th><th>R</th><th>rd</th><th>L</th><th>FL</th><th>De</th><th>注記</th>"
      );
      parts.push("</tr></thead><tbody>");
      liq.forEach(function (row) {
        const layer = byLayer[row.layerId];
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml((layer && (layer.name || layer.id)) || row.layerId || "—") + "</td>");
        parts.push("<td>" + escapeHtml(row.status === "ok" ? "判定" : "対象外") + "</td>");
        parts.push('<td class="num">' + f.num(row.N1, 2) + "</td>");
        parts.push('<td class="num">' + f.num(row.Na, 2) + "</td>");
        parts.push('<td class="num">' + f.num(row.R, 3) + "</td>");
        parts.push('<td class="num">' + f.num(row.rd, 3) + "</td>");
        parts.push('<td class="num">' + f.num(row.L, 3) + "</td>");
        parts.push('<td class="num">' + f.num(row.FL, 3) + "</td>");
        parts.push('<td class="num">' + f.num(row.de, 2) + "</td>");
        parts.push("<td>" + dash(row.note) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
    }
    parts.push("</section>");
    return parts.join("");
  }

  function specSection(project, firstCase, layers) {
    const f = F();
    const spec = (project && project.pileSpec) || {};
    const footing = (project && project.footing) || {};
    const bearing = (firstCase && firstCase.bearing) || {};
    const head = Number(footing.depthGL_m);
    const L = Number(spec.length_m);
    const D = Number(spec.diameter_m);
    const tip = head + L;
    const cut = tip - D;
    const nTip = tipN(layers, spec, footing);
    const rows = skinRows(layers, spec, footing, bearing.skinBreakdown);
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>杭仕様・支持力内訳</h2>");
    parts.push('  <table class="data-table meta-table">');
    parts.push(kvRow("杭種", escapeHtml(PILE_TYPE_LABELS[spec.pileType] || spec.pileType || "—")));
    parts.push(kvRow("施工法", escapeHtml(METHOD_LABELS[spec.method] || spec.method || "—")));
    parts.push(
      kvRow("支持形式", spec.bearingType === "friction" ? "摩擦杭" : "支持杭")
    );
    parts.push(kvRow("杭径 D", f.num(D, 3) + " m"));
    parts.push(kvRow("杭長 L", f.num(L, 2) + " m"));
    parts.push(kvRow("杭頭深度", f.num(head, 2) + " m"));
    parts.push(kvRow("杭先端深度", f.num(tip, 2) + " m"));
    if (spec.wallThickness_mm != null) {
      parts.push(kvRow("肉厚", f.num(spec.wallThickness_mm, 1) + " mm"));
    }
    if (spec.corrosionAllowance_mm != null) {
      parts.push(kvRow("腐食代", f.num(spec.corrosionAllowance_mm, 1) + " mm"));
    }
    if (spec.rotaryBladeRatio != null) {
      parts.push(kvRow("羽根比 Dw/Dp", f.num(spec.rotaryBladeRatio, 1)));
    }
    if (spec.innerExcavationTip) {
      parts.push(
        kvRow("中掘り先端処理", escapeHtml(TIP_LABELS[spec.innerExcavationTip] || spec.innerExcavationTip))
      );
    }
    parts.push(kvRow("E", f.num(spec.E_kNm2, 0) + " kN/m²"));
    parts.push(kvRow("fck", f.num(spec.fck_Nmm2, 0) + " N/mm²"));
    parts.push(
      kvRow(
        "主鉄筋",
        escapeHtml(spec.rebarGrade || "—") +
          " D" +
          f.num(spec.rebarDia_mm, 0) +
          " × " +
          f.num(spec.rebarCount, 0) +
          "、かぶり " +
          f.num(spec.cover_mm, 0) +
          " mm"
      )
    );
    parts.push(
      kvRow(
        "帯鉄筋",
        "D" + f.num(spec.stirrupDia_mm, 0) + " @ " + f.num(spec.stirrupPitch_mm, 0) + " mm"
      )
    );
    parts.push(kvRow("杭頭結合", spec.headJoint === "hinge" ? "ヒンジ" : "剛結"));
    parts.push("</table>");

    parts.push("  <h3>先端 qd</h3>");
    parts.push('  <table class="data-table meta-table">');
    parts.push(kvRow("先端平均 N", f.num(bearing.nTip, 1)));
    if (nTip) {
      parts.push(
        kvRow(
          "先端 N 平均区間",
          f.num(nTip.from, 2) +
            "〜" +
            f.num(nTip.to, 2) +
            " m（先端上下 1D" +
            (nTip.truncated ? "、下方層不足" : "") +
            "）"
        )
      );
    }
    parts.push(kvRow("qd", f.num(bearing.qd, 0) + " kN/m²"));
    parts.push(kvRow("先端面積 A", f.num(bearing.ap, 4) + " m²"));
    parts.push(kvRow("面積の種類", escapeHtml(AREA_KIND_LABELS[bearing.areaKind] || bearing.areaKind || "—")));
    parts.push(kvRow("Qp = qd A", f.num(bearing.qp, 1) + " kN"));
    parts.push("</table>");

    parts.push("  <h3>周面摩擦 fi（1D 控除）</h3>");
    parts.push(
      '<p class="note">周面対象: ' +
        f.num(head, 2) +
        "〜" +
        f.num(cut, 2) +
        " m。先端から上方 1D（" +
        f.num(cut, 2) +
        "〜" +
        f.num(tip, 2) +
        " m、長さ " +
        f.num(D, 3) +
        " m）は計上しない。</p>"
    );
    parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
    parts.push(
      "<th>層</th><th>交差長 [m]</th><th>計上 [m]</th><th>1D 控除 [m]</th><th>fi [kN/m²]</th><th>De</th><th>fi×De</th>"
    );
    parts.push("</tr></thead><tbody>");
    rows.forEach(function (row) {
      const layer = row.layer;
      parts.push("<tr>");
      parts.push("<td>" + escapeHtml(layer.name || layer.id) + "</td>");
      parts.push('<td class="num">' + f.num(row.fullLen, 3) + "</td>");
      parts.push('<td class="num">' + f.num(row.countedLen, 3) + "</td>");
      parts.push('<td class="num">' + f.num(row.deducted, 3) + "</td>");
      parts.push('<td class="num">' + f.num(row.fi, 1) + "</td>");
      parts.push('<td class="num">' + f.num(row.de, 2) + "</td>");
      parts.push('<td class="num">' + f.num(row.fiUsed, 1) + "</td>");
      parts.push("</tr>");
    });
    parts.push("</tbody></table></div>");
    parts.push('  <table class="data-table meta-table">');
    parts.push(kvRow("Qs", f.num(bearing.qs, 1) + " kN"));
    parts.push(kvRow("Ru = Qp + Qs", f.num(bearing.ru, 1) + " kN"));
    parts.push(kvRow("Wp（有効重量）", f.num(bearing.wp, 1) + " kN"));
    parts.push(kvRow("Kv", f.num(bearing.kv, 1) + " kN/m（a=" + f.num(bearing.aKv, 3) + "）"));
    parts.push("</table>");
    const spr0 = firstCase && firstCase.springs;
    if (spr0) {
      parts.push("  <h3>水平地盤反力係数 kH</h3>");
      parts.push(
        '<p class="note">B<sub>H</sub>=√(D/β)。層ごとの kH を杭頭から 1/β で平均し、Chang と杭頭ばねに使う。α は常時 1・地震時 2（N 値法）。</p>'
      );
      parts.push('  <table class="data-table meta-table">');
      parts.push(kvRow("β", f.num(spr0.beta, 4) + " m⁻¹"));
      parts.push(kvRow("1/β", f.num(spr0.oneBeta, 3) + " m"));
      parts.push(kvRow("BH", f.num(spr0.BH, 3) + " m"));
      parts.push(kvRow("kH（平均）", f.num(spr0.kH, 0) + " kN/m³"));
      parts.push(kvRow("α", f.num(spr0.alpha, 2)));
      parts.push("</table>");
      if (spr0.layers && spr0.layers.length) {
        parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
        parts.push("<th>層</th><th>N</th><th>E0 [kN/m²]</th><th>kH [kN/m³]</th><th>1/β 内の長さ [m]</th>");
        parts.push("</tr></thead><tbody>");
        spr0.layers.forEach(function (row) {
          parts.push("<tr>");
          parts.push("<td>" + escapeHtml(row.name || row.layerId || "—") + "</td>");
          parts.push('<td class="num">' + f.num(row.nValue, 1) + "</td>");
          parts.push('<td class="num">' + f.num(row.E0, 0) + "</td>");
          parts.push('<td class="num">' + f.num(row.kH, 0) + "</td>");
          parts.push('<td class="num">' + f.num(row.lengthInBeta, 3) + "</td>");
          parts.push("</tr>");
        });
        parts.push("</tbody></table></div>");
      }
    }
    if (bearing.nsfApplied) {
      parts.push("  <h3>負の周面摩擦（参考）</h3>");
      parts.push(
        '<p class="note">中立点は圧密層下端 GL-' +
          f.num(bearing.nsfNeutral_m, 2) +
          " m。杭頭〜中立点の fi を下向き Pn とし、押込み判定は P+Pn。Ra の式（Ru/n − Wp）は変えない。</p>"
      );
      parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push("<th>層</th><th>区間 [m]</th><th>長さ [m]</th><th>fi [kN/m²]</th>");
      parts.push("</tr></thead><tbody>");
      (bearing.nsfBreakdown || []).forEach(function (row) {
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(row.layerId) + "</td>");
        parts.push(
          '<td class="num">' + f.num(row.overlapTop, 2) + "〜" + f.num(row.overlapBottom, 2) + "</td>"
        );
        parts.push('<td class="num">' + f.num(row.length_m, 3) + "</td>");
        parts.push('<td class="num">' + f.num(row.fi, 1) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
      parts.push('  <table class="data-table meta-table">');
      parts.push(kvRow("Pn", f.num(bearing.pn, 1) + " kN"));
      parts.push("</table>");
    }
    if (bearing.flags && bearing.flags.length) {
      parts.push('<ul class="flag-list">');
      bearing.flags.forEach(function (flag) {
        parts.push("<li>" + escapeHtml(flag) + "</li>");
      });
      parts.push("</ul>");
    }
    parts.push("</section>");
    return parts.join("");
  }

  function bearingCasesSection(cases) {
    const f = F();
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>ケースごとの許容支持力</h2>");
    (cases || []).forEach(function (c) {
      const lc = c.loadCase || {};
      const b = c.bearing || {};
      parts.push("  <h3>" + caseTitle(lc) + "</h3>");
      if (isL2(lc.type) || !b.raApplicable) {
        parts.push("<p>L2 は許容支持力の対象外</p>");
      } else {
        parts.push(
          '<p class="result-kv"><span>Ra = ' +
            f.num(b.ra, 1) +
            " kN（n = " +
            f.num(b.nPush, 1) +
            "）</span><span>Pta = " +
            f.num(b.pta, 1) +
            " kN（n = " +
            f.num(b.nPull, 1) +
            "）</span></p>"
        );
      }
      if (b.nsfApplied) {
        parts.push(
          '<p class="result-kv"><span>Pn（参考） = ' +
            f.num(b.pn, 1) +
            " kN</span><span>押込み判定は P+Pn</span></p>"
        );
      }
    });
    parts.push("</section>");
    return parts.join("");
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

  function displacementSection(cases) {
    const f = F();
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>変位・杭反力</h2>");
    (cases || []).forEach(function (c) {
      const lc = c.loadCase || {};
      const b = c.bearing || {};
      const dx = c.dispX || {};
      const dy = c.dispY || {};
      parts.push("  <h3>" + caseTitle(lc) + "</h3>");
      parts.push(
        '<p class="result-kv"><span>δv = ' +
          mm(dx.dv) +
          " mm</span><span>δh,x = " +
          mm(dx.dh) +
          " mm</span><span>αx = " +
          f.num(dx.rotation, 6) +
          " rad</span></p>"
      );
      parts.push(
        '<p class="result-kv"><span>δh,y = ' +
          mm(dy.dh) +
          " mm</span><span>αy = " +
          f.num(dy.rotation, 6) +
          " rad</span></p>"
      );
      parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>杭</th><th>L [m]</th><th>傾斜</th><th>支配</th><th>P [kN]</th><th>H [kN]</th><th>M [kNm]</th><th>δv [mm]</th><th>軸力</th>"
      );
      parts.push("</tr></thead><tbody>");
      (c.piles || []).forEach(function (p) {
        const dv = p.governing === "y" ? (p.yDir && p.yDir.dv) : (p.xDir && p.xDir.dv);
        const bp = p.bearing || b;
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(p.id) + "</td>");
        parts.push('<td class="num">' + f.num(p.length_m, 2) + "</td>");
        parts.push(
          '<td class="num">' +
            f.num(p.inclination_deg, 1) +
            (Number(p.inclination_deg) ? "°/" + f.num(p.azim_deg, 0) + "°" : "") +
            "</td>"
        );
        parts.push("<td>" + escapeHtml(p.governing) + "</td>");
        parts.push('<td class="num">' + f.num(p.P, 1) + "</td>");
        parts.push('<td class="num">' + f.num(p.H, 1) + "</td>");
        parts.push('<td class="num">' + f.num(p.M, 1) + "</td>");
        parts.push('<td class="num">' + mm(dv) + "</td>");
        parts.push("<td>" + badge(axialOk(bp, p.P)) + "</td>");
        parts.push("</tr>");
      });
      parts.push("</tbody></table></div>");
    });
    parts.push("</section>");
    return parts.join("");
  }

  function sectionSection(cases) {
    const f = F();
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>断面・杭頭</h2>");
    (cases || []).forEach(function (c) {
      const lc = c.loadCase || {};
      parts.push("  <h3>" + caseTitle(lc) + "</h3>");
      parts.push('  <div class="table-wrap"><table class="data-table"><thead><tr>');
      parts.push(
        "<th>杭</th><th>σc</th><th>σca</th><th>コンクリート</th><th>σs</th><th>σsa</th><th>鉄筋</th><th>杭頭押抜き</th><th>杭頭支圧</th>"
      );
      parts.push("</tr></thead><tbody>");
      (c.piles || []).forEach(function (p) {
        const s = p.section || {};
        const h = p.pileHead || {};
        parts.push("<tr>");
        parts.push("<td>" + escapeHtml(p.id) + "</td>");
        parts.push('<td class="num">' + f.num(s.sigma_c, 2) + "</td>");
        parts.push('<td class="num">' + f.num(s.sigma_ca, 2) + "</td>");
        parts.push("<td>" + (s.checkApplicable ? badge(s.ok_c) : "—") + "</td>");
        parts.push('<td class="num">' + f.num(s.sigma_s, 1) + "</td>");
        parts.push('<td class="num">' + f.num(s.sigma_sa, 1) + "</td>");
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
    });
    parts.push("</section>");
    return parts.join("");
  }

  function flagsSection(result) {
    const flags = collectFlags(result);
    const parts = [];
    parts.push("<section>");
    parts.push("  <h2>フラグ一覧</h2>");
    if (!flags.length) {
      parts.push('<p class="note">フラグなし</p>');
    } else {
      parts.push('<ul class="flag-list">');
      flags.forEach(function (flag) {
        parts.push("<li>" + escapeHtml(flag) + "</li>");
      });
      parts.push("</ul>");
    }
    parts.push("</section>");
    return parts.join("");
  }

  function build(lastResult) {
    const parts = [];
    parts.push('<article class="report-doc">');
    parts.push('  <p class="disclaimer-banner">' + escapeHtml(DISCLAIMER) + "</p>");
    parts.push("  <h1>杭基礎 設計計算書（H24 参照）</h1>");
    parts.push('<p class="report-sub">平成24年道路橋示方書を参照した安定・支持力・変位法・断面の検討補助</p>');

    if (!lastResult || !lastResult.project) {
      parts.push('<p class="report-error">計算結果がありません。</p>');
      parts.push("</article>");
      return parts.join("");
    }

    const project = lastResult.project;
    const layers = builtLayers(project);
    const cases = lastResult.cases || [];
    const liqCase = pickLiqCase(cases);
    let specCase = cases[0] || null;
    for (let i = 0; i < cases.length; i++) {
      if (cases[i].loadCase && cases[i].loadCase.type === "permanent") {
        specCase = cases[i];
        break;
      }
    }

    parts.push(metaSection(project));
    parts.push(summarySection(lastResult));
    parts.push(layoutSection(lastResult));
    parts.push(soilSection(project, liqCase, layers));
    parts.push(specSection(project, specCase, layers));
    parts.push(bearingCasesSection(cases));
    parts.push(displacementSection(cases));
    parts.push(sectionSection(cases));
    parts.push(flagsSection(lastResult));

    parts.push('<footer class="report-footer">');
    parts.push("<p>生成: 杭基礎 設計補助ツール（H24 参照）。計算過程は画面入力に基づく自動算定です。</p>");
    parts.push("</footer>");
    parts.push("</article>");
    return parts.join("");
  }

  function render(el, lastResult) {
    if (!el) return;
    el.innerHTML = build(lastResult);
  }

  return { render: render };
})();
