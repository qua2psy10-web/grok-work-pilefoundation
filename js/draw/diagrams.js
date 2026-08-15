window.PileFoundation = window.PileFoundation || {};
window.PileFoundation.draw = window.PileFoundation.draw || {};

window.PileFoundation.draw.diagrams = (function () {
  const FONT = "12px 'Hiragino Sans', 'Noto Sans JP', 'Segoe UI', sans-serif";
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
    const a = Math.abs(v);
    const d = a >= 100 ? 0 : a >= 10 ? 1 : 2;
    const t = Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    return String(t);
  }

  function render(canvas, opts) {
    const ready = prepare(canvas, 640, 360);
    if (!ready) return;
    const ctx = ready.ctx;
    const W = ready.w;
    const H = ready.h;
    opts = opts || {};
    const points = opts.points || [];
    const qty = opts.quantity === "S" || opts.quantity === "y" ? opts.quantity : "M";
    const axisLabel =
      qty === "S" ? "せん断力 [kN]" : qty === "y" ? "変位 [mm]" : "曲げモーメント [kN·m]";

    function valueOf(p) {
      if (qty === "S") return Number(p.S);
      if (qty === "y") return Number(p.y) * 1000;
      return Number(p.M);
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    if (!points.length) {
      ctx.fillStyle = "#5c6b7a";
      ctx.font = FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("断面力データなし", W / 2, H / 2);
      return;
    }

    let zMax = 0;
    let mMin = 0;
    let mMax = 0;
    points.forEach(function (p) {
      const z = Number(p.z);
      const m = valueOf(p);
      if (Number.isFinite(z) && z > zMax) zMax = z;
      if (Number.isFinite(m)) {
        if (m < mMin) mMin = m;
        if (m > mMax) mMax = m;
      }
    });
    if (!(zMax > 0)) zMax = 1;
    if (mMax - mMin < 1e-9) {
      mMin -= 1;
      mMax += 1;
    }
    const mPad = (mMax - mMin) * 0.08;
    mMin -= mPad;
    mMax += mPad;

    const padL = 52;
    const padR = 18;
    const padT = 30;
    const padB = 40;
    const plotW = Math.max(20, W - padL - padR);
    const plotH = Math.max(20, H - padT - padB);

    function xOf(m) {
      return padL + ((m - mMin) / (mMax - mMin)) * plotW;
    }
    function yOf(z) {
      return padT + (z / zMax) * plotH;
    }

    ctx.strokeStyle = "#d8dee6";
    ctx.lineWidth = 1;
    const mStep = niceStep(mMax - mMin, 6);
    const zStep = niceStep(zMax, 6);
    const m0 = Math.ceil(mMin / mStep) * mStep;
    for (let m = m0; m <= mMax + 1e-9; m += mStep) {
      const x = xOf(m);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
    }
    const z0 = 0;
    for (let z = z0; z <= zMax + 1e-9; z += zStep) {
      const y = yOf(z);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "#1a2332";
    ctx.strokeRect(padL + 0.5, padT + 0.5, plotW - 1, plotH - 1);

    const xZero = xOf(0);
    if (xZero > padL + 0.5 && xZero < padL + plotW - 0.5) {
      ctx.save();
      ctx.strokeStyle = "#8a93a0";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(xZero, padT);
      ctx.lineTo(xZero, padT + plotH);
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.strokeStyle = "#1f4e79";
    ctx.lineWidth = 1.8;
    let started = false;
    points.forEach(function (p) {
      const val = valueOf(p);
      if (!Number.isFinite(Number(p.z)) || !Number.isFinite(val)) return;
      const x = xOf(val);
      const y = yOf(p.z);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();

    ctx.fillStyle = "#1a2332";
    ctx.font = FONT_SM;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let m = m0; m <= mMax + 1e-9; m += mStep) {
      ctx.fillText(fmt(m), xOf(m), padT + plotH + 5);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let z = z0; z <= zMax + 1e-9; z += zStep) {
      ctx.fillText(fmt(z), padL - 6, yOf(z));
    }

    ctx.font = FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(axisLabel, padL + plotW / 2, H - 8);

    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("深度 [m]", 0, 0);
    ctx.restore();
  }

  return { render: render };
})();
