// Image-processing algorithms: trim, edge-aware upscaling, transforms,
// palette extraction, color replacement, background removal, outlining,
// HSL adjustment.

import { cloneCanvas } from "./canvas.js";
import {
  rgbToHex, hexToRgb, rgbToHsl, hslToRgb,
} from "./color.js";

// ---------------------------------------------------------------------------
// Trim — strip transparent edges
// ---------------------------------------------------------------------------

export const trimTransparent = (src, padding = 0, alphaThreshold = 0) => {
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext("2d");
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) {
    const dst = document.createElement("canvas");
    dst.width = 1;
    dst.height = 1;
    return { canvas: dst, trimmed: { left: w, right: 0, top: h, bottom: 0 } };
  }
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(w - 1, maxX + padding);
  maxY = Math.min(h - 1, maxY + padding);
  const nw = maxX - minX + 1;
  const nh = maxY - minY + 1;
  const dst = document.createElement("canvas");
  dst.width = nw;
  dst.height = nh;
  dst.getContext("2d").drawImage(src, minX, minY, nw, nh, 0, 0, nw, nh);
  return {
    canvas: dst,
    trimmed: { left: minX, top: minY, right: w - maxX - 1, bottom: h - maxY - 1 },
  };
};

// ---------------------------------------------------------------------------
// scale2x / scale3x — EPX edge-aware upscaling for pixel art
// ---------------------------------------------------------------------------

export const scale2x = (src) => {
  const w = src.width, h = src.height;
  const sd = src.getContext("2d").getImageData(0, 0, w, h).data;
  const dst = document.createElement("canvas");
  dst.width = w * 2;
  dst.height = h * 2;
  const dctx = dst.getContext("2d");
  const img = dctx.createImageData(w * 2, h * 2);
  const out = img.data;
  const at = (x, y) => {
    if (x < 0) return -1;
    if (y < 0) return -2;
    if (x >= w) return -3;
    if (y >= h) return -4;
    const i = (y * w + x) * 4;
    return sd[i] * 0x1000000 + sd[i + 1] * 0x10000 + sd[i + 2] * 0x100 + sd[i + 3];
  };
  const copyPx = (sx, sy, dx, dy) => {
    const cx = Math.max(0, Math.min(w - 1, sx));
    const cy = Math.max(0, Math.min(h - 1, sy));
    const si = (cy * w + cx) * 4;
    const di = (dy * w * 2 + dx) * 4;
    out[di] = sd[si];
    out[di + 1] = sd[si + 1];
    out[di + 2] = sd[si + 2];
    out[di + 3] = sd[si + 3];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const B = at(x, y - 1);
      const D = at(x - 1, y);
      const F = at(x + 1, y);
      const H = at(x, y + 1);
      let p0 = [x, y], p1 = [x, y], p2 = [x, y], p3 = [x, y];
      if (B !== H && D !== F) {
        if (D === B) p0 = [x - 1, y];
        if (B === F) p1 = [x + 1, y];
        if (D === H) p2 = [x - 1, y];
        if (H === F) p3 = [x + 1, y];
      }
      copyPx(p0[0], p0[1], x * 2, y * 2);
      copyPx(p1[0], p1[1], x * 2 + 1, y * 2);
      copyPx(p2[0], p2[1], x * 2, y * 2 + 1);
      copyPx(p3[0], p3[1], x * 2 + 1, y * 2 + 1);
    }
  }
  dctx.putImageData(img, 0, 0);
  return dst;
};

export const scale3x = (src) => {
  const w = src.width, h = src.height;
  const sd = src.getContext("2d").getImageData(0, 0, w, h).data;
  const dst = document.createElement("canvas");
  dst.width = w * 3;
  dst.height = h * 3;
  const dctx = dst.getContext("2d");
  const img = dctx.createImageData(w * 3, h * 3);
  const out = img.data;
  const at = (x, y) => {
    if (x < 0) return -1;
    if (y < 0) return -2;
    if (x >= w) return -3;
    if (y >= h) return -4;
    const i = (y * w + x) * 4;
    return sd[i] * 0x1000000 + sd[i + 1] * 0x10000 + sd[i + 2] * 0x100 + sd[i + 3];
  };
  const copyPx = (sx, sy, dx, dy) => {
    const cx = Math.max(0, Math.min(w - 1, sx));
    const cy = Math.max(0, Math.min(h - 1, sy));
    const si = (cy * w + cx) * 4;
    const di = (dy * w * 3 + dx) * 4;
    out[di] = sd[si];
    out[di + 1] = sd[si + 1];
    out[di + 2] = sd[si + 2];
    out[di + 3] = sd[si + 3];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const A = at(x - 1, y - 1);
      const B = at(x, y - 1);
      const C = at(x + 1, y - 1);
      const D = at(x - 1, y);
      const E = at(x, y);
      const F = at(x + 1, y);
      const G = at(x - 1, y + 1);
      const H = at(x, y + 1);
      const I = at(x + 1, y + 1);
      const e = [
        [x, y], [x, y], [x, y],
        [x, y], [x, y], [x, y],
        [x, y], [x, y], [x, y],
      ];
      if (B !== H && D !== F) {
        if (D === B) e[0] = [x - 1, y];
        if ((D === B && E !== C) || (B === F && E !== A)) e[1] = [x, y - 1];
        if (B === F) e[2] = [x + 1, y];
        if ((D === B && E !== G) || (D === H && E !== A)) e[3] = [x - 1, y];
        if ((B === F && E !== I) || (F === H && E !== C)) e[5] = [x + 1, y];
        if (D === H) e[6] = [x - 1, y];
        if ((D === H && E !== I) || (F === H && E !== G)) e[7] = [x, y + 1];
        if (F === H) e[8] = [x + 1, y];
      }
      for (let i = 0; i < 9; i++) {
        const dx = x * 3 + (i % 3);
        const dy = y * 3 + Math.floor(i / 3);
        copyPx(e[i][0], e[i][1], dx, dy);
      }
    }
  }
  dctx.putImageData(img, 0, 0);
  return dst;
};

// ---------------------------------------------------------------------------
// Transforms — flip, rotate, HSL adjustment, outline
// ---------------------------------------------------------------------------

export const flipH = (src) => {
  const dst = document.createElement("canvas");
  dst.width = src.width;
  dst.height = src.height;
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return dst;
};

export const flipV = (src) => {
  const dst = document.createElement("canvas");
  dst.width = src.width;
  dst.height = src.height;
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.translate(0, src.height);
  ctx.scale(1, -1);
  ctx.drawImage(src, 0, 0);
  return dst;
};

export const rotate90 = (src) => {
  const dst = document.createElement("canvas");
  dst.width = src.height;
  dst.height = src.width;
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.translate(src.height, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return dst;
};

export const rotate180 = (src) => {
  const dst = document.createElement("canvas");
  dst.width = src.width;
  dst.height = src.height;
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.translate(src.width, src.height);
  ctx.rotate(Math.PI);
  ctx.drawImage(src, 0, 0);
  return dst;
};

export const rotate270 = (src) => {
  const dst = document.createElement("canvas");
  dst.width = src.height;
  dst.height = src.width;
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.translate(0, src.width);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return dst;
};

// Hue shift in degrees, sat/light as multipliers (1 = unchanged).
export const adjustHsl = (src, hueShift = 0, satMul = 1, lightMul = 1) => {
  const dst = cloneCanvas(src);
  const ctx = dst.getContext("2d");
  const img = ctx.getImageData(0, 0, dst.width, dst.height);
  const data = img.data;
  const hueDelta = hueShift / 360;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    h = (h + hueDelta) % 1;
    if (h < 0) h += 1;
    s = Math.max(0, Math.min(1, s * satMul));
    l = Math.max(0, Math.min(1, l * lightMul));
    const [r, g, b] = hslToRgb(h, s, l);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);
  return dst;
};

// Stamp a colored border around opaque pixels. Canvas grows by `thickness`
// on each side. Circular kernel for smoother corners.
export const addOutline = (src, color, thickness = 1) => {
  const t = Math.max(1, Math.min(8, thickness));
  const sw = src.width, sh = src.height;
  const w = sw + t * 2;
  const h = sh + t * 2;
  const dst = document.createElement("canvas");
  dst.width = w;
  dst.height = h;
  const dctx = dst.getContext("2d");
  const srcCtx = src.getContext("2d");
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;
  const outImg = dctx.createImageData(w, h);
  const outData = outImg.data;
  const { r, g, b } = hexToRgb(color);
  const tSq = t * t;
  for (let oy = 0; oy < h; oy++) {
    for (let ox = 0; ox < w; ox++) {
      let hit = false;
      for (let dy = -t; dy <= t && !hit; dy++) {
        for (let dx = -t; dx <= t && !hit; dx++) {
          if (dx * dx + dy * dy > tSq) continue;
          const sx = ox - t + dx;
          const sy = oy - t + dy;
          if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
          if (srcData[(sy * sw + sx) * 4 + 3] > 0) hit = true;
        }
      }
      if (hit) {
        const oi = (oy * w + ox) * 4;
        outData[oi] = r;
        outData[oi + 1] = g;
        outData[oi + 2] = b;
        outData[oi + 3] = 255;
      }
    }
  }
  dctx.putImageData(outImg, 0, 0);
  dctx.drawImage(src, t, t);
  return dst;
};

// ---------------------------------------------------------------------------
// Palette — extraction and color replacement
// ---------------------------------------------------------------------------

// Returns top N colors by frequency. Colors quantized to 5 bits per channel
// for bucketing.
export const extractPalette = (canvas, count = 12) => {
  const ctx = canvas.getContext("2d");
  const { data, width, height } = ctx.getImageData(
    0, 0, canvas.width, canvas.height
  );
  const buckets = new Map();
  const total = width * height;
  const step = total > 500000 ? 4 : total > 100000 ? 2 : 1;
  for (let i = 0; i < data.length; i += 4 * step) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([k, freq]) => {
      const r = ((k >> 10) & 31) << 3;
      const g = ((k >> 5) & 31) << 3;
      const b = (k & 31) << 3;
      return { r, g, b, freq, hex: rgbToHex(r, g, b) };
    });
};

// Replace one color with another, within a tolerance.
export const replaceColor = (src, fromHex, toHex, tolerance = 8) => {
  const dst = cloneCanvas(src);
  const ctx = dst.getContext("2d");
  const imgData = ctx.getImageData(0, 0, dst.width, dst.height);
  const data = imgData.data;
  const f = hexToRgb(fromHex);
  const t = hexToRgb(toHex);
  const t2 = tolerance * tolerance * 3;
  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - f.r;
    const dg = data[i + 1] - f.g;
    const db = data[i + 2] - f.b;
    if (dr * dr + dg * dg + db * db <= t2) {
      data[i] = t.r;
      data[i + 1] = t.g;
      data[i + 2] = t.b;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return dst;
};

// Chroma-key background removal — set alpha=0 where color matches targetHex
// within tolerance.
export const removeBackground = (src, targetHex, tolerance) => {
  const dst = cloneCanvas(src);
  const ctx = dst.getContext("2d");
  const imgData = ctx.getImageData(0, 0, dst.width, dst.height);
  const data = imgData.data;
  const { r: tr, g: tg, b: tb } = hexToRgb(targetHex);
  const t2 = tolerance * tolerance * 3;
  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - tr;
    const dg = data[i + 1] - tg;
    const db = data[i + 2] - tb;
    if (dr * dr + dg * dg + db * db <= t2) data[i + 3] = 0;
  }
  ctx.putImageData(imgData, 0, 0);
  return dst;
};
