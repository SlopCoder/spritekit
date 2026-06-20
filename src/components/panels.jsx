// All 10 tool panels.
//
// Pattern: panels that mutate canvases produce a transform function
// (canvas) => canvas and call onApply(transformFn). App.jsx wires onApply
// to applyToSelection which iterates the transform over every selected
// file, so batch behavior is automatic.

import React, { useEffect, useMemo, useState } from "react";
import {
  Check, Crop, Scissors, Download, Layers, Eraser,
  RotateCcw,
} from "lucide-react";

import { C } from "../theme.js";
import { PIVOT_PRESETS } from "../constants.js";
import {
  Btn, NumberField, Toggle, Section, SliderRow,
  animBtnStyle, transformBtnStyle,
} from "./ui.jsx";
import { FrameStrip } from "./preview.jsx";

import { canvasToBlob } from "../lib/canvas.js";
import {
  trimTransparent, scale2x, scale3x,
  flipH, flipV, rotate90, rotate180, rotate270,
  adjustHsl, addOutline,
  extractPalette, replaceColor, removeBackground,
} from "../lib/image-ops.js";
import { resizeCanvas } from "../lib/canvas.js";
import { buildSpriteSheet, sliceSheet } from "../lib/spritesheet.js";
import { createZip } from "../lib/zip.js";
import {
  buildTexturePackerJson, buildGodotSpriteFrames, buildAsepriteJson,
} from "../lib/exporters.js";
import { downloadBlob, swapExt, stripExt } from "../lib/utils.js";
import { rgbToHex } from "../lib/color.js";
import { Play, Pause, SkipBack, SkipForward } from "lucide-react";

// =========================================================================
// ResizePanel
// =========================================================================

export const ResizePanel = ({ file, onApply, batchCount = 1 }) => {
  const [pct, setPct] = useState(100);
  const [w, setW] = useState(file.canvas.width);
  const [h, setH] = useState(file.canvas.height);
  const [lock, setLock] = useState(true);
  const [algo, setAlgo] = useState("nearest");
  const [mode, setMode] = useState("pct");

  useEffect(() => {
    setPct(100);
    setW(file.canvas.width);
    setH(file.canvas.height);
  }, [file.id]);

  const ratio = file.canvas.width / file.canvas.height;
  const isPixelScale = algo === "scale2x" || algo === "scale3x";
  const fixedFactor = algo === "scale2x" ? 2 : algo === "scale3x" ? 3 : null;

  const onPct = (v) => {
    setPct(v);
    setW(Math.round((file.canvas.width * v) / 100));
    setH(Math.round((file.canvas.height * v) / 100));
  };
  const onW = (v) => {
    setW(v);
    if (lock) setH(Math.round(v / ratio));
  };
  const onH = (v) => {
    setH(v);
    if (lock) setW(Math.round(v * ratio));
  };

  const targetW = isPixelScale
    ? file.canvas.width * fixedFactor
    : mode === "pct"
    ? Math.round((file.canvas.width * pct) / 100)
    : w;
  const targetH = isPixelScale
    ? file.canvas.height * fixedFactor
    : mode === "pct"
    ? Math.round((file.canvas.height * pct) / 100)
    : h;

  const apply = () => {
    if (algo === "scale2x") onApply((c) => scale2x(c));
    else if (algo === "scale3x") onApply((c) => scale3x(c));
    else if (mode === "pct") {
      const factor = pct / 100;
      onApply((c) =>
        resizeCanvas(
          c,
          Math.max(1, Math.round(c.width * factor)),
          Math.max(1, Math.round(c.height * factor)),
          algo === "nearest"
        )
      );
    } else {
      onApply((c) => resizeCanvas(c, w, h, algo === "nearest"));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title="Algorithm">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
          {[
            ["nearest", "Nearest", "Crisp pixel art"],
            ["smooth", "Smooth", "Bilinear, for photos"],
            ["scale2x", "scale2x", "Edge-aware 2×"],
            ["scale3x", "scale3x", "Edge-aware 3×"],
          ].map(([v, l, hint]) => (
            <button
              key={v}
              onClick={() => setAlgo(v)}
              title={hint}
              style={{
                padding: "8px 10px",
                background: algo === v ? C.accentBg : C.surfaceHi,
                color: algo === v ? C.accent : C.textDim,
                border: `1px solid ${algo === v ? C.accentDim : C.border}`,
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
                fontFamily: "ui-monospace, monospace",
                textAlign: "left",
                fontWeight: algo === v ? 600 : 400,
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
          {algo === "scale2x" && "Edge-detect upscale by 2×. Best for pixel-art sprites with hard edges."}
          {algo === "scale3x" && "Edge-detect upscale by 3×. Same family, larger output."}
          {algo === "nearest" && "Blocky scaling. Use for pixel art at integer factors."}
          {algo === "smooth" && "Bilinear filtering. Use for photos and smooth graphics."}
        </div>
      </Section>

      {!isPixelScale && (
        <Section title="Mode">
          <div style={{ display: "flex", gap: 4, background: C.bg, padding: 3, borderRadius: 6 }}>
            {[["pct", "Percent"], ["px", "Pixels"]].map(([v, l]) => (
              <button
                key={v}
                onClick={() => setMode(v)}
                style={{
                  flex: 1,
                  padding: "6px 8px",
                  fontSize: 12,
                  borderRadius: 4,
                  border: "none",
                  cursor: "pointer",
                  background: mode === v ? C.surfaceHi2 : "transparent",
                  color: mode === v ? C.text : C.muted,
                  fontWeight: mode === v ? 600 : 400,
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </Section>
      )}

      {!isPixelScale && mode === "pct" && (
        <Section title="Scale">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <input
              type="range"
              min={10}
              max={800}
              step={10}
              value={pct}
              onChange={(e) => onPct(Number(e.target.value))}
              style={{ flex: 1, accentColor: C.accent }}
            />
            <span
              style={{
                fontFamily: "ui-monospace, monospace",
                fontSize: 13,
                color: C.text,
                minWidth: 56,
                textAlign: "right",
              }}
            >
              {pct}%
            </span>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[50, 100, 200, 300, 400].map((p) => (
              <button
                key={p}
                onClick={() => onPct(p)}
                style={{
                  background: pct === p ? C.accentBg : C.surfaceHi,
                  color: pct === p ? C.accent : C.textDim,
                  border: `1px solid ${pct === p ? C.accentDim : C.border}`,
                  borderRadius: 4,
                  padding: "4px 10px",
                  fontSize: 12,
                  fontFamily: "ui-monospace, monospace",
                  cursor: "pointer",
                }}
              >
                {p}%
              </button>
            ))}
          </div>
        </Section>
      )}

      {!isPixelScale && mode === "px" && (
        <Section title="Dimensions">
          <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
            <NumberField label="Width" value={w} onChange={onW} min={1} suffix="px" />
            <NumberField label="Height" value={h} onChange={onH} min={1} suffix="px" />
          </div>
          <Toggle checked={lock} onChange={setLock} label="Lock aspect ratio" />
        </Section>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div
          style={{
            fontSize: 11,
            color: C.muted,
            fontFamily: "ui-monospace, monospace",
            padding: "8px 10px",
            background: C.bg,
            borderRadius: 4,
            border: `1px solid ${C.border}`,
          }}
        >
          {file.canvas.width} × {file.canvas.height} → {targetW} × {targetH}
        </div>
        <Btn variant="primary" full onClick={apply}>
          <Check size={14} />{" "}
          {batchCount > 1 ? `Apply to ${batchCount} files` : "Apply resize"}
        </Btn>
      </div>
    </div>
  );
};

// =========================================================================
// TrimPanel
// =========================================================================

export const TrimPanel = ({ file, onApply, batchCount = 1 }) => {
  const [padding, setPadding] = useState(0);
  const [threshold, setThreshold] = useState(0);

  const preview = useMemo(() => {
    const { canvas, trimmed } = trimTransparent(file.canvas, padding, threshold);
    return { canvas, trimmed };
  }, [file.canvas, padding, threshold]);

  const apply = () =>
    onApply((c) => trimTransparent(c, padding, threshold).canvas);

  const t = preview.trimmed;
  const nothingToTrim =
    preview.canvas.width === file.canvas.width &&
    preview.canvas.height === file.canvas.height;

  const hasTransparency = useMemo(() => {
    const ctx = file.canvas.getContext("2d");
    const w = file.canvas.width;
    const h = file.canvas.height;
    const step = Math.max(1, Math.floor((w * h) / 10000));
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4 * step) {
      if (data[i] < 255) return true;
    }
    return false;
  }, [file.canvas]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div
        style={{
          fontSize: 12,
          color: C.textDim,
          padding: "10px 12px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.5,
        }}
      >
        Strips transparent pixels from the edges of the image. Useful for cleaning up
        sprites with extra whitespace around them.
      </div>

      {!hasTransparency && (
        <div
          style={{
            fontSize: 12,
            color: "#fcd34d",
            padding: "10px 12px",
            background: "#3d2f1a",
            borderRadius: 4,
            border: `1px solid #92651b`,
            lineHeight: 1.5,
          }}
        >
          <strong style={{ display: "block", marginBottom: 4 }}>
            Nothing transparent in this image.
          </strong>
          Trim only works when there's transparent space around your content.
          JPG files never have transparency — try a PNG export from your art tool,
          or use the <span style={{ color: C.accent }}>Remove BG</span> tool first.
        </div>
      )}

      {hasTransparency && nothingToTrim && (
        <div
          style={{
            fontSize: 12,
            color: "#fcd34d",
            padding: "10px 12px",
            background: "#3d2f1a",
            borderRadius: 4,
            border: `1px solid #92651b`,
            lineHeight: 1.5,
          }}
        >
          <strong style={{ display: "block", marginBottom: 4 }}>
            No edges to trim.
          </strong>
          The image has transparency but no fully transparent rows or columns on
          the edges. Try raising the alpha threshold.
        </div>
      )}

      <Section title="Keep padding">
        <NumberField label="Pixels" value={padding} onChange={setPadding} min={0} suffix="px" />
      </Section>

      <Section title="Alpha threshold">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <input
            type="range"
            min={0}
            max={254}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            style={{ flex: 1, accentColor: C.accent }}
          />
          <span
            style={{
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              color: C.text,
              minWidth: 28,
              textAlign: "right",
            }}
          >
            {threshold}
          </span>
        </div>
      </Section>

      <div
        style={{
          fontSize: 11,
          color: C.muted,
          fontFamily: "ui-monospace, monospace",
          padding: "10px 12px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.6,
        }}
      >
        {file.canvas.width} × {file.canvas.height} → {preview.canvas.width} ×{" "}
        {preview.canvas.height}
        <br />
        <span style={{ color: C.muted }}>
          would trim: {t.left}L · {t.right}R · {t.top}T · {t.bottom}B
        </span>
      </div>

      <Btn variant="primary" full onClick={apply} disabled={nothingToTrim && batchCount <= 1}>
        <Crop size={14} />{" "}
        {batchCount > 1
          ? `Trim ${batchCount} files`
          : nothingToTrim
          ? "Nothing to trim"
          : "Apply trim"}
      </Btn>
    </div>
  );
};

// =========================================================================
// TransformPanel — flip, rotate, HSL, outline
// =========================================================================

export const TransformPanel = ({ file, onApply, batchCount }) => {
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(100);
  const [light, setLight] = useState(100);
  const [outlineColor, setOutlineColor] = useState("#000000");
  const [outlineThickness, setOutlineThickness] = useState(1);

  const isBatch = batchCount > 1;
  const targetLabel = isBatch ? ` (${batchCount} files)` : "";

  const doFlipH = () => onApply((c) => flipH(c));
  const doFlipV = () => onApply((c) => flipV(c));
  const doRotate90 = () => onApply((c) => rotate90(c));
  const doRotate180 = () => onApply((c) => rotate180(c));
  const doRotate270 = () => onApply((c) => rotate270(c));

  const applyHsl = () => {
    if (hue === 0 && sat === 100 && light === 100) return;
    onApply((c) => adjustHsl(c, hue, sat / 100, light / 100));
    setHue(0);
    setSat(100);
    setLight(100);
  };

  const applyOutline = () =>
    onApply((c) => addOutline(c, outlineColor, outlineThickness));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title={`Flip${targetLabel}`}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
          <button onClick={doFlipH} style={transformBtnStyle} title="Flip horizontal">
            ⇆ Horizontal
          </button>
          <button onClick={doFlipV} style={transformBtnStyle} title="Flip vertical">
            ⇅ Vertical
          </button>
        </div>
      </Section>

      <Section title={`Rotate${targetLabel}`}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
          <button onClick={doRotate90} style={transformBtnStyle} title="Rotate 90° clockwise">
            90° ↻
          </button>
          <button onClick={doRotate180} style={transformBtnStyle} title="Rotate 180°">
            180°
          </button>
          <button onClick={doRotate270} style={transformBtnStyle} title="Rotate 90° counter-clockwise">
            90° ↺
          </button>
        </div>
      </Section>

      <Section title={`Color${targetLabel}`}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <SliderRow label="Hue" value={hue} min={-180} max={180} onChange={setHue} unit="°" center={0} />
          <SliderRow label="Saturation" value={sat} min={0} max={200} onChange={setSat} unit="%" center={100} />
          <SliderRow label="Lightness" value={light} min={0} max={200} onChange={setLight} unit="%" center={100} />
        </div>
        <Btn
          variant="primary"
          full
          onClick={applyHsl}
          disabled={hue === 0 && sat === 100 && light === 100}
        >
          <Check size={14} /> Apply color shift{targetLabel}
        </Btn>
      </Section>

      <Section title={`Outline${targetLabel}`}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            type="color"
            value={outlineColor}
            onChange={(e) => setOutlineColor(e.target.value)}
            style={{
              width: 36,
              height: 36,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              cursor: "pointer",
              padding: 2,
              background: "transparent",
            }}
          />
          <input
            type="text"
            value={outlineColor}
            onChange={(e) => setOutlineColor(e.target.value)}
            style={{
              flex: 1,
              background: C.bg,
              color: C.text,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              padding: "8px 10px",
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              outline: "none",
            }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span
            style={{
              fontSize: 11,
              color: C.muted,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              minWidth: 70,
            }}
          >
            Thickness
          </span>
          <input
            type="range"
            min={1}
            max={6}
            value={outlineThickness}
            onChange={(e) => setOutlineThickness(Number(e.target.value))}
            style={{ flex: 1, accentColor: C.accent }}
          />
          <span
            style={{
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              color: C.text,
              minWidth: 28,
              textAlign: "right",
            }}
          >
            {outlineThickness}px
          </span>
        </div>
        <Btn variant="primary" full onClick={applyOutline}>
          <Check size={14} /> Apply outline{targetLabel}
        </Btn>
        <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
          Adds a colored border around opaque pixels. The canvas grows by the
          thickness on each side. Requires transparency.
        </div>
      </Section>
    </div>
  );
};

// =========================================================================
// FormatPanel — format conversion + batch export
// =========================================================================

export const FormatPanel = ({ file, selectedFiles = [] }) => {
  const [fmt, setFmt] = useState("png");
  const [quality, setQuality] = useState(92);

  const filesToExport = selectedFiles.length > 1 ? selectedFiles : [file];
  const isBatch = filesToExport.length > 1;
  const mime = fmt === "jpg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png";
  const ext = fmt === "jpg" ? "jpg" : fmt;

  const exportFile = async () => {
    if (filesToExport.length === 1) {
      const blob = await canvasToBlob(
        filesToExport[0].canvas, mime,
        fmt === "png" ? undefined : quality / 100
      );
      if (!blob) return;
      downloadBlob(blob, swapExt(filesToExport[0].name, ext));
      return;
    }
    const entries = [];
    const seen = new Map();
    for (const f of filesToExport) {
      const blob = await canvasToBlob(f.canvas, mime, fmt === "png" ? undefined : quality / 100);
      if (!blob) continue;
      let name = swapExt(f.name, ext);
      const count = seen.get(name) || 0;
      if (count > 0) name = stripExt(name) + `_${count}.${ext}`;
      seen.set(swapExt(f.name, ext), count + 1);
      entries.push({ name, blob });
    }
    const zip = await createZip(entries);
    downloadBlob(zip, `spritekit-${ext}-${filesToExport.length}.zip`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title="Target format">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          {["png", "jpg", "webp"].map((f) => (
            <button
              key={f}
              onClick={() => setFmt(f)}
              style={{
                padding: "10px 8px",
                background: fmt === f ? C.accentBg : C.surfaceHi,
                color: fmt === f ? C.accent : C.textDim,
                border: `1px solid ${fmt === f ? C.accentDim : C.border}`,
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
                fontFamily: "ui-monospace, monospace",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                fontWeight: 600,
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </Section>

      {fmt !== "png" && (
        <Section title="Quality">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <input
              type="range"
              min={10}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              style={{ flex: 1, accentColor: C.accent }}
            />
            <span
              style={{
                fontFamily: "ui-monospace, monospace",
                fontSize: 13,
                color: C.text,
                minWidth: 36,
                textAlign: "right",
              }}
            >
              {quality}
            </span>
          </div>
        </Section>
      )}

      <div
        style={{
          fontSize: 11,
          color: C.muted,
          padding: "8px 10px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.5,
        }}
      >
        {fmt === "png" && "Lossless. Preserves transparency. Best for pixel art and UI."}
        {fmt === "jpg" && "Lossy, smaller files. No transparency. Best for photos."}
        {fmt === "webp" && "Lossy with alpha. Modern engines and web."}
      </div>

      <Btn variant="primary" full onClick={exportFile}>
        <Download size={14} />
        {isBatch
          ? `Export ${filesToExport.length} files as .${ext} (zip)`
          : `Export as .${ext}`}
      </Btn>
    </div>
  );
};

// =========================================================================
// PalettePanel — extract + replace colors
// =========================================================================

export const PalettePanel = ({ file, onApply, batchCount = 1 }) => {
  const [count, setCount] = useState(12);
  const [picked, setPicked] = useState(null);
  const [replacement, setReplacement] = useState("#ff6b9d");

  const palette = useMemo(() => extractPalette(file.canvas, count), [file.canvas, count]);

  const apply = () => {
    if (!picked) return;
    onApply((c) => replaceColor(c, picked, replacement, 8));
    setPicked(null);
  };

  const downloadPalette = () => {
    const text = palette.map((p) => p.hex).join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    downloadBlob(blob, stripExt(file.name) + "-palette.hex");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section
        title="Extracted colors"
        action={
          <button
            onClick={downloadPalette}
            style={{
              background: "none",
              border: "none",
              color: C.muted,
              fontSize: 11,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Download size={11} /> .hex
          </button>
        }
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="range"
            min={4}
            max={32}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            style={{ flex: 1, accentColor: C.accent }}
          />
          <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 12, color: C.text, minWidth: 20 }}>
            {count}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
          {palette.map((p, i) => (
            <button
              key={i}
              onClick={() => setPicked(p.hex)}
              title={p.hex}
              style={{
                aspectRatio: "1",
                background: p.hex,
                border: `2px solid ${picked === p.hex ? C.accent : "transparent"}`,
                borderRadius: 4,
                cursor: "pointer",
                position: "relative",
                outline: `1px solid ${C.border}`,
                outlineOffset: -1,
              }}
            />
          ))}
        </div>
        {picked && (
          <div
            style={{
              fontFamily: "ui-monospace, monospace",
              fontSize: 11,
              color: C.text,
              padding: "6px 8px",
              background: C.bg,
              borderRadius: 4,
              border: `1px solid ${C.border}`,
            }}
          >
            picked: {picked}
          </div>
        )}
      </Section>

      <Section title="Replace picked color">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            type="color"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            style={{
              width: 36,
              height: 36,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              background: "transparent",
              cursor: "pointer",
              padding: 2,
            }}
          />
          <input
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            style={{
              flex: 1,
              background: C.bg,
              color: C.text,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              padding: "8px 10px",
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              outline: "none",
            }}
          />
        </div>
        <Btn variant="primary" full onClick={apply} disabled={!picked}>
          <Check size={14} />{" "}
          {batchCount > 1 ? `Replace in ${batchCount} files` : "Replace color"}
        </Btn>
      </Section>
    </div>
  );
};

// =========================================================================
// BgRemovePanel — chroma-key background removal
// =========================================================================

export const BgRemovePanel = ({ file, onApply, batchCount = 1 }) => {
  const [target, setTarget] = useState("#ffffff");
  const [tolerance, setTolerance] = useState(20);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    const ctx = file.canvas.getContext("2d");
    const p = ctx.getImageData(0, 0, 1, 1).data;
    setTarget(rgbToHex(p[0], p[1], p[2]));
    setPreview(null);
  }, [file.id]);

  useEffect(() => {
    const next = removeBackground(file.canvas, target, tolerance);
    setPreview(next);
  }, [file.canvas, target, tolerance]);

  const apply = () => onApply((c) => removeBackground(c, target, tolerance));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title="Background color">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            type="color"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            style={{
              width: 36,
              height: 36,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              cursor: "pointer",
              padding: 2,
              background: "transparent",
            }}
          />
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            style={{
              flex: 1,
              background: C.bg,
              color: C.text,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              padding: "8px 10px",
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              outline: "none",
            }}
          />
        </div>
        <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
          Auto-sampled from the top-left pixel. Edit the hex or use the picker.
        </div>
      </Section>

      <Section title="Tolerance">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <input
            type="range"
            min={0}
            max={120}
            value={tolerance}
            onChange={(e) => setTolerance(Number(e.target.value))}
            style={{ flex: 1, accentColor: C.accent }}
          />
          <span
            style={{
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              color: C.text,
              minWidth: 28,
              textAlign: "right",
            }}
          >
            {tolerance}
          </span>
        </div>
        <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
          Higher values remove more shades of the chosen color. Useful for anti-aliased edges.
        </div>
      </Section>

      <Btn variant="primary" full onClick={apply}>
        <Check size={14} />{" "}
        {batchCount > 1 ? `Remove in ${batchCount} files` : "Apply removal"}
      </Btn>
    </div>
  );
};

// =========================================================================
// PivotPanel
// =========================================================================

export const PivotPanel = ({ file, files, selectedIds, onUpdateFile }) => {
  const w = file.canvas.width;
  const h = file.canvas.height;
  const px = file.pivotX ?? Math.round(w / 2);
  const py = file.pivotY ?? Math.round(h / 2);

  const setPivot = (x, y, applyAll = false) => {
    const cx = Math.max(0, Math.min(w, Math.round(x)));
    const cy = Math.max(0, Math.min(h, Math.round(y)));
    if (applyAll && selectedIds.length > 1) {
      for (const id of selectedIds) {
        const target = files.find((f) => f.id === id);
        if (!target) continue;
        const fx = cx / w;
        const fy = cy / h;
        onUpdateFile(id, {
          pivotX: Math.round(fx * target.canvas.width),
          pivotY: Math.round(fy * target.canvas.height),
        });
      }
    } else {
      onUpdateFile(file.id, { pivotX: cx, pivotY: cy });
    }
  };

  const isBatch = selectedIds.length > 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div
        style={{
          fontSize: 12,
          color: C.textDim,
          padding: "10px 12px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.5,
        }}
      >
        Click on the sprite to set its pivot (anchor) point. Pivot is exported in
        TexturePacker JSON for engines that consume it.
      </div>

      <Section title="Presets">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
          {PIVOT_PRESETS.map(([id, label, fx, fy]) => {
            const active = px === Math.round(fx * w) && py === Math.round(fy * h);
            return (
              <button
                key={id}
                onClick={() => setPivot(fx * w, fy * h)}
                style={{
                  padding: "10px 6px",
                  background: active ? C.accentBg : C.surfaceHi,
                  color: active ? C.accent : C.textDim,
                  border: `1px solid ${active ? C.accentDim : C.border}`,
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 16,
                  fontFamily: "ui-monospace, monospace",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Coordinates">
        <div style={{ display: "flex", gap: 12 }}>
          <NumberField label="X" value={px} onChange={(v) => setPivot(v, py)} min={0} max={w} suffix={`/ ${w}`} />
          <NumberField label="Y" value={py} onChange={(v) => setPivot(px, v)} min={0} max={h} suffix={`/ ${h}`} />
        </div>
        <div
          style={{
            fontSize: 11,
            color: C.muted,
            fontFamily: "ui-monospace, monospace",
            padding: "8px 10px",
            background: C.bg,
            borderRadius: 4,
            border: `1px solid ${C.border}`,
          }}
        >
          fraction: ({(px / w).toFixed(3)}, {(py / h).toFixed(3)})
        </div>
      </Section>

      {isBatch && (
        <Section title="Batch">
          <Btn variant="primary" full onClick={() => setPivot(px, py, true)}>
            <Check size={14} /> Apply same pivot to {selectedIds.length} files
          </Btn>
          <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
            Uses the relative position so files of different sizes still get the
            equivalent anchor point.
          </div>
        </Section>
      )}

      {file.pivotX != null && (
        <Btn
          variant="ghost"
          full
          onClick={() => onUpdateFile(file.id, { pivotX: null, pivotY: null })}
        >
          <RotateCcw size={13} /> Reset to default (center)
        </Btn>
      )}
    </div>
  );
};

// =========================================================================
// SpriteSheetPanel — pack + engine metadata exports
// =========================================================================

export const SpriteSheetPanel = ({ files, onAddCanvas, fps }) => {
  const [cellW, setCellW] = useState(32);
  const [cellH, setCellH] = useState(32);
  const [cols, setCols] = useState(Math.min(8, files.length || 1));
  const [padding, setPadding] = useState(0);
  const [exportFmt, setExportFmt] = useState("png");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (files.length === 0) return;
    const maxW = Math.max(...files.map((f) => f.canvas.width));
    const maxH = Math.max(...files.map((f) => f.canvas.height));
    setCellW(maxW);
    setCellH(maxH);
    setCols(Math.min(8, files.length));
  }, [files.length]);

  const buildSheetAndCells = () => {
    const sheet = buildSpriteSheet(
      files.map((f) => f.canvas),
      cellW, cellH, cols, padding
    );
    const cells = files.map((f, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padding + col * (cellW + padding);
      const y = padding + row * (cellH + padding);
      const dx = Math.round((cellW - f.canvas.width) / 2);
      const dy = Math.round((cellH - f.canvas.height) / 2);
      return {
        name: stripExt(f.name) || `frame_${i}`,
        x: x + dx, y: y + dy,
        w: f.canvas.width, h: f.canvas.height,
        sourceW: f.canvas.width, sourceH: f.canvas.height,
        pivotX: f.pivotX, pivotY: f.pivotY,
      };
    });
    return { sheet, cells };
  };

  const build = () => {
    if (files.length === 0) return;
    const { sheet } = buildSheetAndCells();
    onAddCanvas(sheet, `spritesheet-${files.length}x.png`);
  };

  const exportWithMetadata = async () => {
    if (files.length === 0) return;
    setExporting(true);
    try {
      const { sheet, cells } = buildSheetAndCells();
      const imageName = `spritesheet-${files.length}f.png`;
      const baseName = `spritesheet-${files.length}f`;
      const pngBlob = await canvasToBlob(sheet, "image/png");
      let metaName, metaContent, metaMime;
      switch (exportFmt) {
        case "json-tp":
          metaName = `${baseName}.json`;
          metaContent = buildTexturePackerJson({ imageName, cells, sheetW: sheet.width, sheetH: sheet.height });
          metaMime = "application/json";
          break;
        case "json-ase":
          metaName = `${baseName}.json`;
          metaContent = buildAsepriteJson({ imageName, cells, fps, sheetW: sheet.width, sheetH: sheet.height });
          metaMime = "application/json";
          break;
        case "godot":
          metaName = `${baseName}.tres`;
          metaContent = buildGodotSpriteFrames({ imageName, cells, fps });
          metaMime = "text/plain";
          break;
        default:
          downloadBlob(pngBlob, imageName);
          setExporting(false);
          return;
      }
      const metaBlob = new Blob([metaContent], { type: metaMime });
      const zip = await createZip([
        { name: imageName, blob: pngBlob },
        { name: metaName, blob: metaBlob },
      ]);
      downloadBlob(zip, `${baseName}.zip`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div
        style={{
          fontSize: 12,
          color: C.textDim,
          padding: "10px 12px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.5,
        }}
      >
        Packs <span style={{ color: C.text, fontFamily: "ui-monospace, monospace" }}>{files.length}</span> file
        {files.length === 1 ? "" : "s"} into a single grid.
      </div>

      <Section title="Cell size">
        <div style={{ display: "flex", gap: 12 }}>
          <NumberField label="Width" value={cellW} onChange={setCellW} min={1} suffix="px" />
          <NumberField label="Height" value={cellH} onChange={setCellH} min={1} suffix="px" />
        </div>
      </Section>

      <Section title="Grid">
        <div style={{ display: "flex", gap: 12 }}>
          <NumberField label="Columns" value={cols} onChange={setCols} min={1} />
          <NumberField label="Padding" value={padding} onChange={setPadding} min={0} suffix="px" />
        </div>
      </Section>

      <Btn variant="secondary" full onClick={build} disabled={files.length < 1}>
        <Layers size={14} /> Add sheet to file list
      </Btn>

      <Section title="Export with metadata">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
          {[
            ["png", "PNG only", "Just the sheet"],
            ["json-tp", "TexturePacker", "Phaser, PixiJS"],
            ["json-ase", "Aseprite JSON", "Tagged animations"],
            ["godot", "Godot 4 .tres", "SpriteFrames"],
          ].map(([v, l, hint]) => (
            <button
              key={v}
              onClick={() => setExportFmt(v)}
              title={hint}
              style={{
                padding: "8px 10px",
                background: exportFmt === v ? C.accentBg : C.surfaceHi,
                color: exportFmt === v ? C.accent : C.textDim,
                border: `1px solid ${exportFmt === v ? C.accentDim : C.border}`,
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 11,
                fontFamily: "ui-monospace, monospace",
                textAlign: "left",
                fontWeight: exportFmt === v ? 600 : 400,
              }}
            >
              {l}
              <div style={{ fontSize: 10, color: C.muted, marginTop: 2, fontWeight: 400 }}>
                {hint}
              </div>
            </button>
          ))}
        </div>
        <Btn
          variant="primary"
          full
          onClick={exportWithMetadata}
          disabled={files.length < 1 || exporting}
        >
          <Download size={14} />{" "}
          {exporting
            ? "Packing…"
            : exportFmt === "png"
            ? "Download PNG"
            : "Download ZIP (PNG + metadata)"}
        </Btn>
      </Section>
    </div>
  );
};

// =========================================================================
// SlicePanel
// =========================================================================

export const SlicePanel = ({ file, onAddCanvas, onSelectFile }) => {
  const [cellW, setCellW] = useState(32);
  const [cellH, setCellH] = useState(32);
  const [padding, setPadding] = useState(0);

  useEffect(() => {
    const w = file.canvas.width;
    const h = file.canvas.height;
    const guess = (n) => {
      for (const c of [16, 24, 32, 48, 64, 96, 128]) {
        if (n % c === 0) return c;
      }
      return Math.min(n, 32);
    };
    setCellW(guess(w));
    setCellH(guess(h));
  }, [file.id]);

  const cols = Math.max(1, Math.floor((file.canvas.width + padding) / (cellW + padding)));
  const rows = Math.max(1, Math.floor((file.canvas.height + padding) / (cellH + padding)));

  const slice = () => {
    const frames = sliceSheet(file.canvas, cellW, cellH, padding);
    const base = stripExt(file.name);
    let firstId = null;
    frames.forEach((f, i) => {
      const id = onAddCanvas(f, `${base}_${String(i + 1).padStart(3, "0")}.png`);
      if (i === 0) firstId = id;
    });
    if (firstId && onSelectFile) onSelectFile(firstId);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title="Cell size">
        <div style={{ display: "flex", gap: 12 }}>
          <NumberField label="Width" value={cellW} onChange={setCellW} min={1} suffix="px" />
          <NumberField label="Height" value={cellH} onChange={setCellH} min={1} suffix="px" />
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[8, 16, 32, 48, 64].map((s) => (
            <button
              key={s}
              onClick={() => {
                setCellW(s);
                setCellH(s);
              }}
              style={{
                background: cellW === s && cellH === s ? C.accentBg : C.surfaceHi,
                color: cellW === s && cellH === s ? C.accent : C.textDim,
                border: `1px solid ${cellW === s && cellH === s ? C.accentDim : C.border}`,
                borderRadius: 4,
                padding: "4px 10px",
                fontSize: 12,
                fontFamily: "ui-monospace, monospace",
                cursor: "pointer",
              }}
            >
              {s}²
            </button>
          ))}
        </div>
      </Section>

      <Section title="Padding">
        <NumberField label="Between cells" value={padding} onChange={setPadding} min={0} suffix="px" />
      </Section>

      <div
        style={{
          fontSize: 11,
          color: C.muted,
          fontFamily: "ui-monospace, monospace",
          padding: "10px 12px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.6,
        }}
      >
        sheet: {file.canvas.width} × {file.canvas.height}
        <br />
        grid: {cols} × {rows} → {cols * rows} frames
      </div>

      <Btn variant="primary" full onClick={slice}>
        <Scissors size={14} /> Slice into {cols * rows} frames
      </Btn>
    </div>
  );
};

// =========================================================================
// AnimatePanel — playback + GIF export
// =========================================================================

export const AnimatePanel = ({
  files, fps, setFps, playing, setPlaying,
  currentFrame, setCurrentFrame,
  onionSkin, setOnionSkin, loop, setLoop,
  dither, setDither,
  onExportStrip, onExportGif, onUpdateFile, exporting,
}) => {
  const hasFrames = files.length >= 2;

  if (!hasFrames) {
    return (
      <div
        style={{
          fontSize: 12,
          color: C.muted,
          padding: "16px 12px",
          background: C.bg,
          borderRadius: 4,
          border: `1px solid ${C.border}`,
          lineHeight: 1.6,
        }}
      >
        Animation needs at least 2 frames. Upload a sequence, or use{" "}
        <span style={{ color: C.accent }}>Slice</span> to break a sprite sheet into frames.
      </div>
    );
  }

  const safeFrame = Math.min(currentFrame, files.length - 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title="Playback">
        <div style={{ display: "flex", gap: 4 }}>
          <button
            onClick={() => setCurrentFrame(Math.max(0, safeFrame - 1))}
            style={animBtnStyle}
            title="Previous frame"
          >
            <SkipBack size={14} />
          </button>
          <button
            onClick={() => setPlaying(!playing)}
            style={{
              ...animBtnStyle,
              flex: 1,
              background: playing ? C.accent : C.surfaceHi,
              color: playing ? "#1a0a13" : C.text,
              borderColor: playing ? C.accent : C.border,
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? "Pause" : "Play"}
          </button>
          <button
            onClick={() => setCurrentFrame(Math.min(files.length - 1, safeFrame + 1))}
            style={animBtnStyle}
            title="Next frame"
          >
            <SkipForward size={14} />
          </button>
        </div>
      </Section>

      <Section title="Speed">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <input
            type="range"
            min={1}
            max={60}
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
            style={{ flex: 1, accentColor: C.accent }}
          />
          <span
            style={{
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
              color: C.text,
              minWidth: 48,
              textAlign: "right",
            }}
          >
            {fps} fps
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[6, 12, 24, 30, 60].map((f) => (
            <button
              key={f}
              onClick={() => setFps(f)}
              style={{
                background: fps === f ? C.accentBg : C.surfaceHi,
                color: fps === f ? C.accent : C.textDim,
                border: `1px solid ${fps === f ? C.accentDim : C.border}`,
                borderRadius: 4,
                padding: "4px 10px",
                fontSize: 12,
                fontFamily: "ui-monospace, monospace",
                cursor: "pointer",
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Options">
        <Toggle checked={loop} onChange={setLoop} label="Loop playback" />
        <Toggle
          checked={onionSkin}
          onChange={setOnionSkin}
          label="Onion skin"
          hint="Ghost the previous and next frames behind the current one."
        />
        <Toggle
          checked={dither}
          onChange={setDither}
          label="Dither GIF colors"
          hint="Floyd-Steinberg. Smoother gradients on color-limited palettes. Slower encode."
        />
      </Section>

      <Section title={`Frame ${safeFrame + 1} of ${files.length}`}>
        <FrameStrip
          files={files}
          current={safeFrame}
          onPick={(i) => {
            setPlaying(false);
            setCurrentFrame(i);
          }}
        />
        <FrameDelayEditor
          file={files[safeFrame]}
          defaultDelayCs={Math.max(2, Math.round(100 / fps))}
          onUpdate={(delay) => onUpdateFile(files[safeFrame].id, { delay })}
        />
      </Section>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <Btn variant="primary" full onClick={onExportGif} disabled={exporting}>
          <Download size={14} />{" "}
          {exporting
            ? "Encoding GIF…"
            : `Export GIF (${files.length}f${
                files.some((f) => f.delay != null) ? ", custom timing" : ` @ ${fps}fps`
              })`}
        </Btn>
        <Btn variant="secondary" full onClick={onExportStrip}>
          <Download size={14} /> Export as sprite strip
        </Btn>
      </div>
    </div>
  );
};

const FrameDelayEditor = ({ file, defaultDelayCs, onUpdate }) => {
  const custom = file?.delay != null;
  const value = custom ? file.delay : defaultDelayCs;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 8px",
        background: C.bg,
        borderRadius: 4,
        border: `1px solid ${C.border}`,
        fontSize: 11,
      }}
    >
      <span style={{ color: C.muted, fontFamily: "ui-monospace, monospace" }}>delay</span>
      <input
        type="number"
        min={2}
        max={1000}
        value={value}
        onChange={(e) => onUpdate(Math.max(2, Number(e.target.value)))}
        style={{
          width: 56,
          background: C.surfaceHi,
          color: custom ? C.accent : C.text,
          border: `1px solid ${custom ? C.accentDim : C.border}`,
          borderRadius: 3,
          padding: "3px 6px",
          fontFamily: "ui-monospace, monospace",
          fontSize: 11,
          outline: "none",
        }}
      />
      <span style={{ color: C.muted, fontFamily: "ui-monospace, monospace" }}>
        cs ({((value * 10) | 0)}ms)
      </span>
      <div style={{ flex: 1 }} />
      {custom ? (
        <button
          onClick={() => onUpdate(null)}
          style={{
            background: "none",
            border: "none",
            color: C.muted,
            cursor: "pointer",
            fontSize: 10,
            fontFamily: "ui-monospace, monospace",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
          }}
        >
          reset
        </button>
      ) : (
        <span
          style={{
            color: C.muted,
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
          }}
        >
          fps default
        </span>
      )}
    </div>
  );
};
