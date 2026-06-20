// Animated GIF89a encoder built from scratch.
//
// Pipeline:
//   1. Build a global 256-color palette across all frames (index 0 reserved
//      for transparency).
//   2. Quantize each frame to palette indices, either by lookup table (fast)
//      or Floyd-Steinberg dithering (slow but smoother on gradients).
//   3. LZW-encode each frame's index stream.
//   4. Wrap in GIF89a structure with Netscape loop extension.

import { padCanvas } from "./canvas.js";

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

// Returns { palette: Uint8Array(size*3), size: power of 2 in [4, 256] }.
// Index 0 is always reserved for transparent pixels.
const buildGifPalette = (canvases) => {
  const buckets = new Map();
  for (const c of canvases) {
    const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = data[i] >> 3;
      const g = data[i + 1] >> 3;
      const b = data[i + 2] >> 3;
      const key = (r << 10) | (g << 5) | b;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }
  }
  const sorted = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 255);
  const needed = sorted.length + 1; // +1 transparent
  const size = Math.max(4, 1 << Math.ceil(Math.log2(needed)));
  const palette = new Uint8Array(size * 3);
  for (let i = 0; i < sorted.length; i++) {
    const k = sorted[i][0];
    palette[(i + 1) * 3] = ((k >> 10) & 31) << 3;
    palette[(i + 1) * 3 + 1] = ((k >> 5) & 31) << 3;
    palette[(i + 1) * 3 + 2] = (k & 31) << 3;
  }
  return { palette, size };
};

// 32k-entry LUT mapping quantized RGB to palette index. Built once per GIF.
const buildPaletteLUT = (palette, size) => {
  const lut = new Uint8Array(32768);
  for (let r = 0; r < 32; r++) {
    for (let g = 0; g < 32; g++) {
      for (let b = 0; b < 32; b++) {
        const pr = r << 3;
        const pg = g << 3;
        const pb = b << 3;
        let best = 1;
        let bestDist = Infinity;
        for (let k = 1; k < size; k++) {
          const dr = pr - palette[k * 3];
          const dg = pg - palette[k * 3 + 1];
          const db = pb - palette[k * 3 + 2];
          const d = dr * dr + dg * dg + db * db;
          if (d < bestDist) {
            bestDist = d;
            best = k;
          }
        }
        lut[(r << 10) | (g << 5) | b] = best;
      }
    }
  }
  return lut;
};

// ---------------------------------------------------------------------------
// Frame -> indices
// ---------------------------------------------------------------------------

const indexFrame = (canvas, lut, w, h) => {
  const data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const indices = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    if (data[i + 3] < 128) {
      indices[j] = 0;
    } else {
      const key =
        ((data[i] >> 3) << 10) |
        ((data[i + 1] >> 3) << 5) |
        (data[i + 2] >> 3);
      indices[j] = lut[key];
    }
  }
  return indices;
};

// Floyd-Steinberg dithered indexing. Slower because we can't use the LUT —
// we need accurate nearest-color on errored floating-point values — but
// produces visibly smoother gradients on color-limited palettes.
const indexFrameDithered = (canvas, palette, size, w, h) => {
  const data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const indices = new Uint8Array(w * h);
  const buf = new Float32Array(w * h * 3);
  const alpha = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    buf[j * 3] = data[i];
    buf[j * 3 + 1] = data[i + 1];
    buf[j * 3 + 2] = data[i + 2];
    alpha[j] = data[i + 3];
  }
  const findNearest = (r, g, b) => {
    let best = 1, bestDist = Infinity;
    for (let k = 1; k < size; k++) {
      const dr = r - palette[k * 3];
      const dg = g - palette[k * 3 + 1];
      const db = b - palette[k * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) { bestDist = d; best = k; }
    }
    return best;
  };
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (alpha[j] < 128) {
        indices[j] = 0;
        continue;
      }
      const oR = clamp(buf[j * 3]);
      const oG = clamp(buf[j * 3 + 1]);
      const oB = clamp(buf[j * 3 + 2]);
      const pi = findNearest(oR, oG, oB);
      indices[j] = pi;
      const errR = oR - palette[pi * 3];
      const errG = oG - palette[pi * 3 + 1];
      const errB = oB - palette[pi * 3 + 2];
      const push = (nx, ny, frac) => {
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) return;
        const ni = ny * w + nx;
        if (alpha[ni] < 128) return;
        buf[ni * 3] += errR * frac;
        buf[ni * 3 + 1] += errG * frac;
        buf[ni * 3 + 2] += errB * frac;
      };
      push(x + 1, y, 7 / 16);
      push(x - 1, y + 1, 3 / 16);
      push(x, y + 1, 5 / 16);
      push(x + 1, y + 1, 1 / 16);
    }
  }
  return indices;
};

// ---------------------------------------------------------------------------
// LZW (GIF flavor — variable bit width, LSB-first packing)
// ---------------------------------------------------------------------------

const lzwEncodeGif = (indices, minCodeSize) => {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const MAX_CODE = 4095;

  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  const dict = new Map();
  const resetDict = () => {
    dict.clear();
    for (let i = 0; i < clearCode; i++) dict.set(String.fromCharCode(i), i);
    nextCode = endCode + 1;
    codeSize = minCodeSize + 1;
  };
  resetDict();

  const out = [];
  let bitBuf = 0;
  let bitCount = 0;
  const writeCode = (code) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  };

  writeCode(clearCode);

  let w = String.fromCharCode(indices[0]);
  for (let i = 1; i < indices.length; i++) {
    const k = String.fromCharCode(indices[i]);
    const wk = w + k;
    if (dict.has(wk)) {
      w = wk;
    } else {
      writeCode(dict.get(w));
      if (nextCode <= MAX_CODE) {
        dict.set(wk, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) codeSize++;
      } else {
        writeCode(clearCode);
        resetDict();
      }
      w = k;
    }
  }
  writeCode(dict.get(w));
  writeCode(endCode);
  if (bitCount > 0) out.push(bitBuf & 0xff);
  return out;
};

// ---------------------------------------------------------------------------
// encodeGif — main entry point
// ---------------------------------------------------------------------------

// delays: either a number (centiseconds, same for all frames) or an array
//         (one per frame, same unit).
// dither: when true, applies Floyd-Steinberg per frame (slower).
// Returns a Blob with MIME image/gif.
export const encodeGif = (frames, delays = 10, dither = false) => {
  if (frames.length === 0) throw new Error("No frames");
  const w = Math.max(...frames.map((f) => f.width));
  const h = Math.max(...frames.map((f) => f.height));
  const padded = frames.map((f) => padCanvas(f, w, h));

  const { palette, size } = buildGifPalette(padded);
  const lut = dither ? null : buildPaletteLUT(palette, size);

  const bytes = [];
  const pushU16 = (v) => bytes.push(v & 0xff, (v >> 8) & 0xff);
  const pushStr = (s) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };

  pushStr("GIF89a");
  pushU16(w);
  pushU16(h);
  const gctSizeBits = Math.log2(size) - 1;
  bytes.push(0x80 | (7 << 4) | gctSizeBits);
  bytes.push(0); // background color index
  bytes.push(0); // pixel aspect ratio
  for (let i = 0; i < palette.length; i++) bytes.push(palette[i]);

  // Netscape Application Extension — loop forever
  bytes.push(0x21, 0xff, 0x0b);
  pushStr("NETSCAPE2.0");
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const minCodeSize = Math.max(2, Math.ceil(Math.log2(size)));
  const getDelay = (idx) =>
    Array.isArray(delays) ? delays[idx] ?? delays[0] ?? 10 : delays;

  for (let f = 0; f < padded.length; f++) {
    // Graphic Control Extension — disposal=2, transparency on, delay
    bytes.push(0x21, 0xf9, 0x04);
    bytes.push(0x09);
    pushU16(getDelay(f));
    bytes.push(0); // transparent color index = 0
    bytes.push(0); // block terminator

    // Image Descriptor — full-frame, no local color table
    bytes.push(0x2c);
    pushU16(0); pushU16(0); pushU16(w); pushU16(h);
    bytes.push(0);

    // LZW image data
    bytes.push(minCodeSize);
    const indices = dither
      ? indexFrameDithered(padded[f], palette, size, w, h)
      : indexFrame(padded[f], lut, w, h);
    const lzw = lzwEncodeGif(indices, minCodeSize);
    // Pack into sub-blocks (max 255 bytes each)
    for (let i = 0; i < lzw.length; i += 255) {
      const chunkLen = Math.min(255, lzw.length - i);
      bytes.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) bytes.push(lzw[i + j]);
    }
    bytes.push(0);
  }

  bytes.push(0x3b); // trailer
  return new Blob([new Uint8Array(bytes)], { type: "image/gif" });
};
