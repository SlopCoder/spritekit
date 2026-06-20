// Left sidebar — FileRow (with drag-reorder + multi-select checkbox) and
// the EmptyState shown when no files are loaded.

import React, { useEffect, useRef, useState } from "react";
import { Check, X, Upload } from "lucide-react";
import { C } from "../theme.js";

// -- FileRow --------------------------------------------------------------

export const FileRow = ({
  file, active, primary,
  onSelect, onToggle, onRemove, onReorder,
}) => {
  const thumbRef = useRef(null);
  const [hover, setHover] = useState(false);
  const [dropEdge, setDropEdge] = useState(null); // 'top' | 'bottom' | null

  useEffect(() => {
    if (!thumbRef.current) return;
    thumbRef.current.innerHTML = "";
    const canvas = document.createElement("canvas");
    const max = 36;
    const ratio = file.canvas.width / file.canvas.height;
    if (ratio > 1) {
      canvas.width = max;
      canvas.height = max / ratio;
    } else {
      canvas.width = max * ratio;
      canvas.height = max;
    }
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(file.canvas, 0, 0, canvas.width, canvas.height);
    canvas.style.imageRendering = "pixelated";
    thumbRef.current.appendChild(canvas);
  }, [file.canvas]);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-spritekit-row", file.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-spritekit-row")) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          const midY = rect.top + rect.height / 2;
          setDropEdge(e.clientY < midY ? "top" : "bottom");
        }
      }}
      onDragLeave={() => setDropEdge(null)}
      onDrop={(e) => {
        const draggedId = e.dataTransfer.getData("application/x-spritekit-row");
        if (draggedId && draggedId !== file.id) {
          e.preventDefault();
          e.stopPropagation();
          onReorder(draggedId, file.id);
        }
        setDropEdge(null);
      }}
      onClick={(e) => onSelect(e)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 10px",
        borderRadius: 5,
        cursor: "pointer",
        background: primary
          ? C.accentBg
          : active
          ? "rgba(255,107,157,0.08)"
          : hover
          ? C.surfaceHi
          : "transparent",
        border: `1px solid ${
          primary ? C.accentDim : active ? "rgba(196,82,126,0.5)" : "transparent"
        }`,
        marginBottom: 3,
        position: "relative",
        boxShadow:
          dropEdge === "top"
            ? `inset 0 2px 0 ${C.accent}`
            : dropEdge === "bottom"
            ? `inset 0 -2px 0 ${C.accent}`
            : "none",
      }}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        title={active ? "Remove from selection" : "Add to selection"}
        style={{
          width: 16,
          height: 16,
          flexShrink: 0,
          border: `1.5px solid ${active ? C.accent : C.muted}`,
          borderRadius: 3,
          background: active ? C.accent : "transparent",
          cursor: "pointer",
          padding: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {active && <Check size={11} color="#1a0a13" strokeWidth={3} />}
      </button>
      <div
        style={{
          width: 40,
          height: 40,
          background: `
            repeating-conic-gradient(${C.checker2} 0% 25%, ${C.checker1} 0% 50%)
            50% / 8px 8px
          `,
          borderRadius: 3,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          border: `1px solid ${C.border}`,
        }}
      >
        <div ref={thumbRef} style={{ display: "flex" }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 12,
            color: primary ? C.text : C.textDim,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontWeight: primary ? 500 : 400,
          }}
        >
          {file.name}
        </div>
        <div
          style={{
            fontSize: 10,
            color: C.muted,
            fontFamily: "ui-monospace, monospace",
            marginTop: 2,
          }}
        >
          {file.canvas.width}×{file.canvas.height}
        </div>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        style={{
          background: "none",
          border: "none",
          color: C.muted,
          cursor: "pointer",
          padding: 4,
          borderRadius: 3,
          opacity: hover || primary ? 1 : 0,
          transition: "opacity 120ms",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = C.danger)}
        onMouseLeave={(e) => (e.currentTarget.style.color = C.muted)}
      >
        <X size={13} />
      </button>
    </div>
  );
};

// -- EmptyState (shown in main area when no files loaded) -----------------

export const EmptyState = ({ onClick }) => (
  <div
    style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 40,
    }}
  >
    <div
      onClick={onClick}
      style={{
        maxWidth: 480,
        padding: "48px 40px",
        border: `1.5px dashed ${C.border}`,
        borderRadius: 10,
        textAlign: "center",
        cursor: "pointer",
        transition: "border-color 150ms, background 150ms",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = C.accentDim;
        e.currentTarget.style.background = "rgba(255, 107, 157, 0.03)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = C.border;
        e.currentTarget.style.background = "transparent";
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          margin: "0 auto 20px",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gridTemplateRows: "repeat(4, 1fr)",
          gap: 2,
        }}
      >
        {[
          1, 1, 1, 1,
          1, 0, 0, 1,
          1, 0, 0, 1,
          1, 1, 1, 1,
        ].map((v, i) => (
          <div
            key={i}
            style={{ background: v ? C.accent : "transparent", borderRadius: 1 }}
          />
        ))}
      </div>
      <h2
        style={{
          fontSize: 20,
          color: C.text,
          margin: "0 0 8px",
          letterSpacing: "-0.01em",
          fontWeight: 600,
        }}
      >
        Drop assets to begin
      </h2>
      <p
        style={{
          fontSize: 13,
          color: C.muted,
          margin: "0 0 24px",
          lineHeight: 1.6,
        }}
      >
        PNG, JPG, WEBP, GIF, SVG. Resize with pixel-perfect scaling, extract
        palettes, remove backgrounds, pack and slice sprite sheets, export
        anywhere.
      </p>
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          background: C.accent,
          color: "#1a0a13",
          padding: "10px 20px",
          borderRadius: 6,
          fontSize: 13,
          fontWeight: 600,
        }}
      >
        <Upload size={14} /> Choose files
      </div>
      <div
        style={{
          marginTop: 28,
          paddingTop: 20,
          borderTop: `1px solid ${C.border}`,
          display: "flex",
          gap: 18,
          justifyContent: "center",
          fontSize: 11,
          color: C.muted,
          fontFamily: "ui-monospace, monospace",
          letterSpacing: "0.04em",
        }}
      >
        <span>UNITY</span>
        <span>·</span>
        <span>GODOT</span>
        <span>·</span>
        <span>GAMEMAKER</span>
      </div>
    </div>
  </div>
);
