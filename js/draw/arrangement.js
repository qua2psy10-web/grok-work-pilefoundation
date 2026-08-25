window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.draw = window.PileFoundation.draw || {};

window.PileFoundation.draw.arrangement = (function () {
  const FONT = "11px 'Hiragino Sans', 'Noto Sans JP', 'Segoe UI', sans-serif";
  const FONT_SM = "10px 'Hiragino Sans', 'Noto Sans JP', 'Segoe UI', sans-serif";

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

  function fmtM(v) {
    if (!Number.isFinite(v)) return "—";
    const t = Math.round(v * 100) / 100;
    return String(t) + " m";
  }

  function omittedNodes(opts) {
    const ids = opts.omittedIds || [];
    if (!ids.length) return [];
    const rows = Number(opts.rows);
    const cols = Number(opts.cols);
    const sx = Number(opts.spacingX_m);
    const sy = Number(opts.spacingY_m);
    if (!(rows > 0 && cols > 0 && Number.isFinite(sx) && Number.isFinite(sy))) return [];
    const x0 = (cols - 1) / 2;
    const y0 = (rows - 1) / 2;
    const out = [];
    ids.forEach(function (id) {
      const m = /^r(\d+)c(\d+)$/.exec(String(id));
      if (!m) return;
      const row = Number(m[1]);
      const col = Number(m[2]);
      out.push({
        id: id,
        x: (col - x0) * sx,
        y: (row - y0) * sy,
      });
    });
    return out;
  }

  function inferSpacing(nodes, axis) {
    const groups = {};
    (nodes || []).forEach(function (n) {
      const key = axis === "x" ? n.y : n.x;
      const v = axis === "x" ? n.x : n.y;
      const k = String(Math.round(Number(key) * 1e6) / 1e6);
      if (!groups[k]) groups[k] = [];
      groups[k].push(Number(v));
    });
    let minDiff = Infinity;
    Object.keys(groups).forEach(function (k) {
      const arr = groups[k].slice().sort(function (a, b) {
        return a - b;
      });
      for (let i = 1; i < arr.length; i++) {
        const d = arr[i] - arr[i - 1];
        if (d > 1e-9 && d < minDiff) minDiff = d;
      }
    });
    return Number.isFinite(minDiff) ? minDiff : null;
  }

  function dimLine(ctx, x1, y1, x2, y2, label, alongX) {
    ctx.save();
    ctx.strokeStyle = "#5c6b7a";
    ctx.fillStyle = "#5c6b7a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const tick = 5;
    if (alongX) {
      ctx.beginPath();
      ctx.moveTo(x1, y1 - tick);
      ctx.lineTo(x1, y1 + tick);
      ctx.moveTo(x2, y2 - tick);
      ctx.lineTo(x2, y2 + tick);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x1 - tick, y1);
      ctx.lineTo(x1 + tick, y1);
      ctx.moveTo(x2 - tick, y2);
      ctx.lineTo(x2 + tick, y2);
      ctx.stroke();
    }
    ctx.font = FONT_SM;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (alongX) {
      ctx.fillText(label, (x1 + x2) / 2, y1 + 11);
    } else {
      ctx.save();
      ctx.translate(x1 - 11, (y1 + y2) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function render(canvas, opts) {
    const ready = prepare(canvas, 420, 360);
    if (!ready) return;
    const ctx = ready.ctx;
    const W = ready.w;
    const H = ready.h;
    opts = opts || {};
    const footing = opts.footing || {};
    const nodes = opts.nodes || [];
    const omitted = omittedNodes(opts);
    const Lx = Number(footing.Lx_m);
    const Ly = Number(footing.Ly_m);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    let minX = Number.isFinite(Lx) ? -Lx / 2 : 0;
    let maxX = Number.isFinite(Lx) ? Lx / 2 : 0;
    let minY = Number.isFinite(Ly) ? -Ly / 2 : 0;
    let maxY = Number.isFinite(Ly) ? Ly / 2 : 0;
    function expand(p) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    nodes.forEach(expand);
    omitted.forEach(expand);
    if (maxX - minX < 1e-6) {
      minX -= 1;
      maxX += 1;
    }
    if (maxY - minY < 1e-6) {
      minY -= 1;
      maxY += 1;
    }

    const pad = 46;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY) * 0.86;
    const ox = W / 2 - ((minX + maxX) / 2) * scale;
    const oy = H / 2 + ((minY + maxY) / 2) * scale;

    function sx(x) {
      return ox + x * scale;
    }
    function sy(y) {
      return oy - y * scale;
    }

    const D = Number(opts.diameter_m);
    let r = Number.isFinite(D) && D > 0 ? (D / 2) * scale : 8;
    r = Math.max(5, Math.min(r, 18));

    if (Number.isFinite(Lx) && Number.isFinite(Ly) && Lx > 0 && Ly > 0) {
      const x = sx(-Lx / 2);
      const y = sy(Ly / 2);
      const w = Lx * scale;
      const h = Ly * scale;
      ctx.fillStyle = "#e8f0f8";
      ctx.strokeStyle = "#1f4e79";
      ctx.lineWidth = 1.6;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      dimLine(ctx, x, y + h + 16, x + w, y + h + 16, "Lx=" + fmtM(Lx), true);
      dimLine(ctx, x - 16, y + h, x - 16, y, "Ly=" + fmtM(Ly), false);
    }

    ctx.save();
    ctx.strokeStyle = "#8a93a0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad * 0.45, oy);
    ctx.lineTo(W - pad * 0.35, oy);
    ctx.moveTo(ox, pad * 0.45);
    ctx.lineTo(ox, H - pad * 0.35);
    ctx.stroke();
    ctx.fillStyle = "#5c6b7a";
    ctx.font = FONT_SM;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText("x", W - pad * 0.35 + 2, oy - 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("y", ox + 4, pad * 0.45);
    ctx.restore();

    const selectedId = opts.selectedId;

    function drawPile(p, dashed) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      const cx = sx(p.x);
      const cy = sy(p.y);
      const selected = selectedId && p.id === selectedId;
      let pr = r;
      if (Number.isFinite(Number(p.diameter_m)) && Number(p.diameter_m) > 0 && Number.isFinite(D) && D > 0) {
        pr = Math.max(5, Math.min((Number(p.diameter_m) / 2) * scale, 18));
      }
      const theta = Number(p.inclination_deg) || 0;
      if (!dashed && Math.abs(theta) > 1e-6) {
        const az = ((Number(p.azim_deg) || 0) * Math.PI) / 180;
        const len = pr + 10;
        ctx.beginPath();
        ctx.strokeStyle = selected ? "#8a3d12" : "#c45c26";
        ctx.lineWidth = 1.6;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(az) * len, cy - Math.sin(az) * len);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      if (dashed) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "#8a93a0";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = selected ? "#c45c26" : "#1f4e79";
        ctx.fill();
        ctx.strokeStyle = selected ? "#8a3d12" : "#163a5f";
        ctx.lineWidth = selected ? 2.2 : 1;
        ctx.stroke();
      }
      if (p.id) {
        ctx.fillStyle = dashed ? "#5c6b7a" : "#1a2332";
        ctx.font = FONT_SM;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(p.id, cx, cy + pr + 2);
      }
    }

    omitted.forEach(function (p) {
      drawPile(p, true);
    });
    nodes.forEach(function (p) {
      drawPile(p, false);
    });

    let spX = Number(opts.spacingX_m);
    let spY = Number(opts.spacingY_m);
    if (!Number.isFinite(spX)) spX = inferSpacing(nodes, "x");
    if (!Number.isFinite(spY)) spY = inferSpacing(nodes, "y");

    let pairX = null;
    let pairY = null;
    for (let i = 0; i < nodes.length && (!pairX || !pairY); i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        if (!pairX && Math.abs(a.y - b.y) < 1e-9 && Math.abs(Math.abs(a.x - b.x) - spX) < 1e-6) {
          pairX = a.x < b.x ? [a, b] : [b, a];
        }
        if (!pairY && Math.abs(a.x - b.x) < 1e-9 && Math.abs(Math.abs(a.y - b.y) - spY) < 1e-6) {
          pairY = a.y < b.y ? [a, b] : [b, a];
        }
      }
    }

    if (pairX && Number.isFinite(spX)) {
      const y = sy(pairX[0].y) - r - 10;
      dimLine(ctx, sx(pairX[0].x), y, sx(pairX[1].x), y, fmtM(spX), true);
    }
    if (pairY && Number.isFinite(spY)) {
      const x = sx(pairY[0].x) + r + 10;
      dimLine(ctx, x, sy(pairY[0].y), x, sy(pairY[1].y), fmtM(spY), false);
    }

    ctx.fillStyle = "#5c6b7a";
    ctx.font = FONT;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const lines = [];
    if (Number.isFinite(spX)) lines.push("間隔 X = " + fmtM(spX));
    if (Number.isFinite(spY)) lines.push("間隔 Y = " + fmtM(spY));
    lines.forEach(function (t, i) {
      ctx.fillText(t, 8, H - 8 - (lines.length - 1 - i) * 14);
    });
  }

  return { render: render };
})();
