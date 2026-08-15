window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.draw = window.PileFoundation.draw || {};

window.PileFoundation.draw.soilLog = (function () {
  const FONT = "11px 'Hiragino Sans', 'Noto Sans JP', 'Segoe UI', sans-serif";
  const FONT_SM = "10px 'Hiragino Sans', 'Noto Sans JP', 'Segoe UI', sans-serif";
  const FILL = {
    sand: "#f3e2a0",
    clay: "#cbb59a",
    gravel: "#dcc28a",
    rock: "#9aa3ad",
  };
  const STROKE = {
    sand: "#c4a84a",
    clay: "#8e7a62",
    gravel: "#b08a40",
    rock: "#6b737c",
  };

  function prepare(canvas, fallbackW, fallbackH) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const dpr = typeof window !== "undefined" && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
    let cssW = canvas.clientWidth;
    let cssH = canvas.clientHeight;
    if (!(cssW > 0)) cssW = fallbackW;
    if (!(cssH > 0)) cssH = fallbackH;
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    return { ctx: ctx, w: cssW, h: cssH };
  }

  function withDepths(layers) {
    let top = 0;
    return (layers || []).map(function (layer) {
      const has = Number.isFinite(layer.depthTop) && Number.isFinite(layer.depthBottom);
      if (has) {
        top = layer.depthBottom;
        return layer;
      }
      const th = Number(layer.thickness_m) || 0;
      const out = Object.assign({}, layer, { depthTop: top, depthBottom: top + th });
      top += th;
      return out;
    });
  }

  function niceStep(span, target) {
    target = target || 5;
    if (!(span > 0)) return 1;
    const raw = span / target;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / pow;
    let mul = 1;
    if (n > 5) mul = 10;
    else if (n > 2) mul = 5;
    else if (n > 1) mul = 2;
    return mul * pow;
  }

  function fmt(v) {
    if (!Number.isFinite(v)) return "—";
    const t = Math.round(v * 100) / 100;
    return String(t);
  }

  function hatch(ctx, x, y, w, h, type) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = "rgba(26, 35, 50, 0.18)";
    ctx.fillStyle = "rgba(26, 35, 50, 0.22)";
    ctx.lineWidth = 1;
    if (type === "clay") {
      for (let yy = y + 4; yy < y + h; yy += 5) {
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(x + w, yy);
        ctx.stroke();
      }
    } else if (type === "gravel") {
      for (let yy = y + 5; yy < y + h; yy += 8) {
        for (let xx = x + 4 + (Math.floor(yy / 8) % 2) * 4; xx < x + w; xx += 8) {
          ctx.beginPath();
          ctx.arc(xx, yy, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (type === "rock") {
      for (let i = -h; i < w; i += 6) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + h, y + h);
        ctx.stroke();
      }
    } else {
      for (let yy = y + 4; yy < y + h; yy += 6) {
        for (let xx = x + 3 + (Math.floor(yy / 6) % 2) * 3; xx < x + w; xx += 6) {
          ctx.fillRect(xx, yy, 1.1, 1.1);
        }
      }
    }
    ctx.restore();
  }

  function render(canvas, opts) {
    const ready = prepare(canvas, 280, 420);
    if (!ready) return;
    const ctx = ready.ctx;
    const W = ready.w;
    const H = ready.h;
    opts = opts || {};

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const layers = withDepths(opts.layers || []);
    const gwl = Number(opts.gwl_m);
    const head = Number(opts.headDepth_m);
    const tip = Number(opts.tipDepth_m);

    let zMax = 0;
    layers.forEach(function (layer) {
      if (layer.depthBottom > zMax) zMax = layer.depthBottom;
    });
    if (Number.isFinite(tip)) zMax = Math.max(zMax, tip);
    if (Number.isFinite(gwl) && gwl > zMax) zMax = gwl;
    if (!(zMax > 0)) zMax = 1;

    const padT = 24;
    const padB = 28;
    const padL = 40;
    const padR = 10;
    const pileW = 9;
    const colX = padL + pileW + 6;
    const colW = Math.max(72, W - colX - padR);
    const plotT = padT;
    const plotH = Math.max(40, H - padT - padB);

    function yOf(z) {
      return plotT + (z / zMax) * plotH;
    }

    let nMax = 50;
    layers.forEach(function (layer) {
      const n = Number(layer.nValue);
      if (n > nMax) nMax = n;
    });

    layers.forEach(function (layer) {
      const y0 = yOf(layer.depthTop);
      const y1 = yOf(layer.depthBottom);
      const h = Math.max(1, y1 - y0);
      const type = layer.soilType || "sand";
      ctx.fillStyle = FILL[type] || "#e6e2d8";
      ctx.fillRect(colX, y0, colW, h);
      hatch(ctx, colX, y0, colW, h, type);
      ctx.strokeStyle = STROKE[type] || "#b0aaa0";
      ctx.lineWidth = 1;
      ctx.strokeRect(colX + 0.5, y0 + 0.5, colW - 1, h - 1);

      const n = Number(layer.nValue);
      if (Number.isFinite(n) && n > 0) {
        const barMax = colW * 0.58;
        const barW = Math.max(2, (n / nMax) * barMax);
        const mid = (y0 + y1) / 2;
        const barH = Math.min(12, Math.max(5, h * 0.32));
        ctx.fillStyle = "rgba(31, 78, 121, 0.5)";
        ctx.fillRect(colX + 6, mid - barH / 2, barW, barH);
      }

      if (h >= 14) {
        ctx.fillStyle = "#1a2332";
        ctx.font = FONT;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const name = layer.name || "";
        const nTxt = Number.isFinite(n) ? "N=" + fmt(n) : "";
        const label = name && nTxt ? name + "  " + nTxt : name || nTxt;
        ctx.fillText(label, colX + 8, (y0 + y1) / 2, colW - 14);
      }
    });

    if (Number.isFinite(head) && Number.isFinite(tip) && tip > head) {
      const y0 = yOf(Math.max(0, head));
      const y1 = yOf(Math.min(zMax, tip));
      const px = padL;
      ctx.fillStyle = "#4a5560";
      ctx.fillRect(px, y0, pileW, Math.max(1, y1 - y0));
      ctx.strokeStyle = "#1a2332";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, y0 + 0.5, pileW - 1, Math.max(1, y1 - y0) - 1);
      ctx.fillStyle = "#1a2332";
      ctx.font = FONT_SM;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("杭頭", colX + 4, y0 - 1);
      ctx.textBaseline = "top";
      ctx.fillText("杭先端", colX + 4, y1 + 1);
    }

    if (Number.isFinite(gwl) && gwl >= 0 && gwl <= zMax + 1e-9) {
      const y = yOf(gwl);
      ctx.save();
      ctx.strokeStyle = "#1a6fb5";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(colX - 2, y);
      ctx.lineTo(colX + colW + 2, y);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#1a6fb5";
      ctx.font = FONT_SM;
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText("GWL " + fmt(gwl) + " m", colX + colW - 4, y - 2);
    }

    ctx.strokeStyle = "#1a2332";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL - 6, plotT);
    ctx.lineTo(padL - 6, plotT + plotH);
    ctx.stroke();

    ctx.fillStyle = "#1a2332";
    ctx.font = FONT_SM;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("GL", padL - 10, plotT);
    const step = niceStep(zMax, 6);
    for (let z = 0; z <= zMax + 1e-9; z += step) {
      const y = yOf(z);
      ctx.beginPath();
      ctx.moveTo(padL - 10, y);
      ctx.lineTo(padL - 6, y);
      ctx.stroke();
      if (z > 0) ctx.fillText(fmt(z), padL - 12, y);
    }

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#5c6b7a";
    ctx.fillText("N値（横棒）", colX, H - 10);
  }

  return { render: render };
})();
