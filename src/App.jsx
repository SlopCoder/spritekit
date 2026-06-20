// Spritekit — main application component.
//
// Owns: file list, selection state, undo/redo history, animation state,
// playback timer, keyboard shortcuts, top-level layout. Delegates everything
// else to components/panels and components/preview.

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload, Download, X, Trash2, Plus, Check,
  Undo2, Redo2,
} from "lucide-react";

import { C } from "./theme.js";
import { TOOLS, UNDO_LIMIT } from "./constants.js";
import { uid, swapExt, stripExt, downloadBlob } from "./lib/utils.js";
import { fileToCanvas, cloneCanvas, canvasToBlob } from "./lib/canvas.js";
import { buildSpriteSheet } from "./lib/spritesheet.js";
import { createZip } from "./lib/zip.js";
import { encodeGif } from "./lib/gif.js";

import { Btn, selectorBtnStyle } from "./components/ui.jsx";
import { FileRow, EmptyState } from "./components/files.jsx";
import {
  PreviewCanvas, AnimatedPreview, PivotPreview,
} from "./components/preview.jsx";
import {
  ResizePanel, TrimPanel, TransformPanel, FormatPanel,
  PalettePanel, BgRemovePanel, PivotPanel,
  SpriteSheetPanel, SlicePanel, AnimatePanel,
} from "./components/panels.jsx";

export default function App() {
  // -- core state -------------------------------------------------------
  const [files, setFiles] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [tool, setTool] = useState("resize");
  const [dragging, setDragging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  // -- undo / redo ------------------------------------------------------
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  // Wraps setFiles to push the previous state onto the undo stack.
  const updateFiles = useCallback((updater) => {
    setFiles((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next !== prev) {
        setUndoStack((stack) => [...stack.slice(-(UNDO_LIMIT - 1)), prev]);
        setRedoStack([]);
      }
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const prev = stack[stack.length - 1];
      setRedoStack((r) => [...r, files]);
      setFiles(prev);
      setSelectedIds((sel) => sel.filter((id) => prev.some((f) => f.id === id)));
      return stack.slice(0, -1);
    });
  }, [files]);

  const redo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setUndoStack((u) => [...u, files]);
      setFiles(next);
      setSelectedIds((sel) => sel.filter((id) => next.some((f) => f.id === id)));
      return stack.slice(0, -1);
    });
  }, [files]);

  // -- animation state --------------------------------------------------
  const [animFps, setAnimFps] = useState(12);
  const [animPlaying, setAnimPlaying] = useState(true);
  const [animFrame, setAnimFrame] = useState(0);
  const [animOnion, setAnimOnion] = useState(false);
  const [animLoop, setAnimLoop] = useState(true);
  const [animDither, setAnimDither] = useState(false);

  // -- derived ---------------------------------------------------------
  const selected = files.find((f) => f.id === selectedIds[0]) || null;
  const selectionCount = selectedIds.length;
  const isBatch = selectionCount > 1;

  // -- batch ops & helpers ---------------------------------------------
  const applyToSelection = useCallback(
    (transformFn) => {
      const targetIds = selectedIds.length > 0 ? selectedIds : [];
      if (targetIds.length === 0) return;
      updateFiles((prev) =>
        prev.map((f) =>
          targetIds.includes(f.id)
            ? { ...f, canvas: transformFn(f.canvas) }
            : f
        )
      );
    },
    [selectedIds, updateFiles]
  );

  // Update single-file metadata (delay, pivot, etc.). null removes a key.
  const updateFile = (id, partial) => {
    updateFiles((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...partial };
        for (const k of Object.keys(partial)) {
          if (partial[k] === null) delete next[k];
        }
        return next;
      })
    );
  };

  const selectSingle = (id) => setSelectedIds([id]);
  const toggleSelect = (id) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  const selectAll = () => setSelectedIds(files.map((f) => f.id));

  // -- file ingestion --------------------------------------------------
  const ingestFiles = useCallback(
    async (incoming) => {
      setError(null);
      const arr = [...incoming].filter((f) => f.type.startsWith("image/"));
      if (arr.length === 0) {
        setError("No image files found. Try PNG, JPG, WEBP, GIF, or SVG.");
        return;
      }
      const next = [];
      const failed = [];
      for (const file of arr) {
        try {
          const canvas = await fileToCanvas(file);
          if (canvas.width === 0 || canvas.height === 0) {
            failed.push(`${file.name}: zero dimensions`);
            continue;
          }
          next.push({
            id: uid(),
            name: file.name,
            canvas,
            original: cloneCanvas(canvas),
          });
        } catch (e) {
          failed.push(`${file.name}: ${e.message || "could not load"}`);
        }
      }
      if (failed.length > 0) setError(failed.join("\n"));
      if (next.length === 0) return;
      updateFiles((prev) => [...prev, ...next]);
      setSelectedIds((prev) => (prev.length === 0 ? [next[0].id] : prev));
    },
    [updateFiles]
  );

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      if (e.dataTransfer.files.length > 0) ingestFiles(e.dataTransfer.files);
    },
    [ingestFiles]
  );

  const onPick = (e) => {
    if (e.target.files.length > 0) ingestFiles(e.target.files);
    e.target.value = "";
  };

  // -- file ops --------------------------------------------------------
  const resetFile = () => {
    if (!selected) return;
    updateFiles((prev) =>
      prev.map((f) =>
        f.id === selected.id ? { ...f, canvas: cloneCanvas(f.original) } : f
      )
    );
  };

  const removeFile = (id) => {
    updateFiles((prev) => prev.filter((f) => f.id !== id));
    setSelectedIds((prev) => {
      const filtered = prev.filter((x) => x !== id);
      if (filtered.length === 0 && files.length > 1) {
        const fallback = files.find((f) => f.id !== id);
        return fallback ? [fallback.id] : [];
      }
      return filtered;
    });
  };

  const clearAll = () => {
    updateFiles([]);
    setSelectedIds([]);
  };

  const addCanvas = (canvas, name) => {
    const id = uid();
    updateFiles((prev) => [
      ...prev,
      { id, name, canvas, original: cloneCanvas(canvas) },
    ]);
    setSelectedIds([id]);
    return id;
  };

  const reorderFiles = (draggedId, targetId) => {
    if (draggedId === targetId) return;
    updateFiles((prev) => {
      const draggedIdx = prev.findIndex((f) => f.id === draggedId);
      if (draggedIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(draggedIdx, 1);
      if (targetId === null) {
        next.push(moved);
      } else {
        const targetIdx = next.findIndex((f) => f.id === targetId);
        if (targetIdx === -1) next.push(moved);
        else next.splice(targetIdx, 0, moved);
      }
      return next;
    });
  };

  // -- exports ---------------------------------------------------------
  const exportSelected = async () => {
    if (!selected) return;
    const blob = await canvasToBlob(selected.canvas, "image/png");
    if (blob) downloadBlob(blob, swapExt(selected.name, "png"));
  };

  const exportAllZip = async () => {
    if (files.length === 0) return;
    setExporting(true);
    try {
      const entries = [];
      const seenNames = new Map();
      for (const f of files) {
        const blob = await canvasToBlob(f.canvas, "image/png");
        if (!blob) continue;
        let name = swapExt(f.name, "png");
        const count = seenNames.get(name) || 0;
        if (count > 0) name = stripExt(name) + `_${count}.png`;
        seenNames.set(swapExt(f.name, "png"), count + 1);
        entries.push({ name, blob });
      }
      const zip = await createZip(entries);
      downloadBlob(zip, `spritekit-export-${files.length}.zip`);
    } finally {
      setExporting(false);
    }
  };

  const exportSpriteStrip = () => {
    if (files.length < 2) return;
    const maxW = Math.max(...files.map((f) => f.canvas.width));
    const maxH = Math.max(...files.map((f) => f.canvas.height));
    const strip = buildSpriteSheet(
      files.map((f) => f.canvas),
      maxW, maxH, files.length, 0
    );
    addCanvas(strip, `animation-strip-${files.length}f.png`);
    setTool("resize");
  };

  const exportGif = async () => {
    if (files.length < 2) return;
    setExporting(true);
    setError(null);
    try {
      await new Promise((r) => setTimeout(r, 50));
      const defaultDelay = Math.max(2, Math.round(100 / animFps));
      const delays = files.map((f) => f.delay ?? defaultDelay);
      const blob = encodeGif(files.map((f) => f.canvas), delays, animDither);
      const suffix = animDither ? "-dithered" : "";
      downloadBlob(blob, `animation-${files.length}f${suffix}.gif`);
    } catch (e) {
      setError(`GIF encode failed: ${e.message || e}`);
    } finally {
      setExporting(false);
    }
  };

  // -- effects ---------------------------------------------------------

  // Animation playback timer.
  useEffect(() => {
    if (tool !== "animate" || !animPlaying || files.length < 2) return;
    const id = setInterval(() => {
      setAnimFrame((prev) => {
        const next = prev + 1;
        if (next >= files.length) {
          if (animLoop) return 0;
          setAnimPlaying(false);
          return prev;
        }
        return next;
      });
    }, 1000 / animFps);
    return () => clearInterval(id);
  }, [tool, animPlaying, animFps, files.length, animLoop]);

  // Clamp anim frame if files change.
  useEffect(() => {
    if (animFrame >= files.length && files.length > 0) setAnimFrame(0);
  }, [files.length, animFrame]);

  // Keyboard shortcuts.
  useEffect(() => {
    const handler = (e) => {
      const t = e.target;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) {
        return;
      }
      if (tool === "animate" && files.length >= 2) {
        if (e.key === " ") {
          e.preventDefault();
          setAnimPlaying((p) => !p);
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setAnimPlaying(false);
          setAnimFrame((f) => (f - 1 + files.length) % files.length);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setAnimPlaying(false);
          setAnimFrame((f) => (f + 1) % files.length);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
        if (files.length > 0) {
          e.preventDefault();
          selectAll();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === "Escape" && selectedIds.length > 1) {
        e.preventDefault();
        if (selected) setSelectedIds([selected.id]);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        removeFile(selected.id);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  // -- render ----------------------------------------------------------
  const empty = files.length === 0;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: C.bg,
        color: C.text,
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files")) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.target === e.currentTarget) setDragging(false);
      }}
      onDrop={onDrop}
    >
      {/* Drop overlay */}
      {dragging && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(20, 17, 31, 0.85)",
            border: `2px dashed ${C.accent}`,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <Upload size={48} color={C.accent} style={{ margin: "0 auto 16px" }} />
            <div style={{ fontSize: 18, fontWeight: 600, color: C.text }}>Drop to import</div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              PNG, JPG, WEBP, GIF, SVG
            </div>
          </div>
        </div>
      )}

      {/* Error toast */}
      {error && (
        <div
          style={{
            position: "absolute",
            bottom: 20,
            left: "50%",
            transform: "translateX(-50%)",
            background: "#3d1a1a",
            border: `1px solid ${C.danger}`,
            color: "#fecaca",
            padding: "10px 16px",
            borderRadius: 6,
            fontSize: 12,
            maxWidth: "60%",
            zIndex: 60,
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
            whiteSpace: "pre-line",
          }}
        >
          <span style={{ flex: 1 }}>{error}</span>
          <button
            onClick={() => setError(null)}
            style={{
              background: "none",
              border: "none",
              color: "#fecaca",
              cursor: "pointer",
              padding: 0,
              display: "flex",
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header */}
      <header
        style={{
          height: 52,
          borderBottom: `1px solid ${C.border}`,
          background: C.surface,
          display: "flex",
          alignItems: "center",
          padding: "0 18px",
          gap: 16,
          flexShrink: 0,
        }}
      >
        <Brand />
        <div style={{ flex: 1 }} />
        {!empty && (
          <>
            <Btn
              variant="ghost"
              onClick={undo}
              disabled={undoStack.length === 0}
              title="Undo (Cmd/Ctrl+Z)"
            >
              <Undo2 size={14} />
            </Btn>
            <Btn
              variant="ghost"
              onClick={redo}
              disabled={redoStack.length === 0}
              title="Redo (Cmd/Ctrl+Shift+Z)"
            >
              <Redo2 size={14} />
            </Btn>
            <div style={{ width: 1, height: 20, background: C.border, margin: "0 4px" }} />
          </>
        )}
        <span style={{ fontSize: 12, color: C.muted, fontFamily: "ui-monospace, monospace" }}>
          {files.length} {files.length === 1 ? "file" : "files"}
        </span>
        {!empty && (
          <>
            <Btn variant="ghost" onClick={clearAll} title="Remove all files">
              <Trash2 size={13} /> Clear
            </Btn>
            <Btn variant="primary" onClick={exportAllZip} disabled={exporting}>
              <Download size={14} /> {exporting ? "Packing…" : "Export ZIP"}
            </Btn>
          </>
        )}
      </header>

      {/* Body */}
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        {/* Left: file list */}
        <aside
          style={{
            width: 240,
            borderRight: `1px solid ${C.border}`,
            background: C.surface,
            display: "flex",
            flexDirection: "column",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              padding: "12px 14px",
              borderBottom: `1px solid ${C.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span
                style={{
                  fontSize: 11,
                  color: C.muted,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  fontWeight: 600,
                }}
              >
                Files
              </span>
              <button
                onClick={() => fileInputRef.current?.click()}
                style={{
                  background: C.surfaceHi,
                  border: `1px solid ${C.border}`,
                  color: C.textDim,
                  borderRadius: 4,
                  padding: "3px 8px",
                  fontSize: 11,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <Plus size={11} /> Add
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={onPick}
                style={{ display: "none" }}
              />
            </div>
            {files.length > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: 11,
                  fontFamily: "ui-monospace, monospace",
                }}
              >
                <span style={{ color: isBatch ? C.accent : C.muted }}>
                  {selectionCount} / {files.length} selected
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    onClick={selectAll}
                    style={selectorBtnStyle}
                    title="Select all (for batch)"
                  >
                    All
                  </button>
                  <button
                    onClick={() => setSelectedIds(selected ? [selected.id] : [])}
                    style={selectorBtnStyle}
                    title="Select only the primary file"
                    disabled={!selected}
                  >
                    One
                  </button>
                </div>
              </div>
            )}
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 8 }}>
            {empty ? (
              <div
                style={{
                  padding: "24px 12px",
                  textAlign: "center",
                  color: C.muted,
                  fontSize: 12,
                  lineHeight: 1.6,
                }}
              >
                Drop images anywhere, or click Add.
              </div>
            ) : (
              files.map((f) => (
                <FileRow
                  key={f.id}
                  file={f}
                  active={selectedIds.includes(f.id)}
                  primary={f.id === selectedIds[0]}
                  onSelect={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) toggleSelect(f.id);
                    else selectSingle(f.id);
                  }}
                  onToggle={() => toggleSelect(f.id)}
                  onRemove={() => removeFile(f.id)}
                  onReorder={reorderFiles}
                />
              ))
            )}
          </div>
        </aside>

        {/* Center: preview */}
        <main
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            background: C.bg,
          }}
        >
          {empty ? (
            <EmptyState onClick={() => fileInputRef.current?.click()} />
          ) : tool === "animate" && files.length >= 2 ? (
            <>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  minWidth: 0,
                  display: "flex",
                  padding: 32,
                  overflow: "hidden",
                }}
              >
                <AnimatedPreview
                  files={files}
                  currentFrame={animFrame}
                  onionSkin={animOnion}
                />
              </div>
              <StatusBar>
                <span style={{ color: C.text, fontWeight: 500 }}>animation preview</span>
                <span style={{ color: C.muted }}>·</span>
                <span>{files.length} frames @ {animFps} fps</span>
              </StatusBar>
            </>
          ) : tool === "pivot" && selected ? (
            <>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  minWidth: 0,
                  display: "flex",
                  padding: 32,
                  overflow: "hidden",
                }}
              >
                <PivotPreview
                  canvas={selected.canvas}
                  pivotX={selected.pivotX}
                  pivotY={selected.pivotY}
                  onSetPivot={(x, y) =>
                    updateFile(selected.id, { pivotX: x, pivotY: y })
                  }
                />
              </div>
              <StatusBar>
                <span style={{ color: C.text, fontWeight: 500 }}>{selected.name}</span>
                <span style={{ color: C.muted }}>·</span>
                <span>click to set pivot</span>
              </StatusBar>
            </>
          ) : selected ? (
            <>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  minWidth: 0,
                  display: "flex",
                  padding: 32,
                  overflow: "hidden",
                }}
              >
                <PreviewCanvas
                  canvas={selected.canvas}
                  label={`${selected.canvas.width} × ${selected.canvas.height}`}
                />
              </div>
              <StatusBar>
                <span style={{ color: C.text, fontWeight: 500 }}>{selected.name}</span>
                <span style={{ color: C.muted }}>·</span>
                <span>{selected.canvas.width} × {selected.canvas.height}</span>
                <div style={{ flex: 1 }} />
                <button
                  onClick={resetFile}
                  style={{
                    background: "none",
                    border: "none",
                    color: C.muted,
                    fontSize: 11,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    fontFamily: "inherit",
                  }}
                >
                  Reset to original
                </button>
                <button
                  onClick={exportSelected}
                  style={{
                    background: C.surfaceHi,
                    border: `1px solid ${C.border}`,
                    color: C.text,
                    borderRadius: 4,
                    padding: "5px 10px",
                    fontSize: 11,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    fontFamily: "inherit",
                  }}
                >
                  <Download size={11} /> .png
                </button>
              </StatusBar>
            </>
          ) : null}
        </main>

        {/* Right: tools */}
        <aside
          style={{
            width: 320,
            borderLeft: `1px solid ${C.border}`,
            background: C.surface,
            display: "flex",
            flexDirection: "column",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              padding: 10,
              borderBottom: `1px solid ${C.border}`,
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 4,
            }}
          >
            {TOOLS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setTool(id)}
                style={{
                  padding: "10px 6px",
                  background: tool === id ? C.accentBg : "transparent",
                  color: tool === id ? C.accent : C.textDim,
                  border: `1px solid ${tool === id ? C.accentDim : "transparent"}`,
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 11,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 4,
                  fontFamily: "inherit",
                }}
                onMouseEnter={(e) => {
                  if (tool !== id) e.currentTarget.style.background = C.surfaceHi;
                }}
                onMouseLeave={(e) => {
                  if (tool !== id) e.currentTarget.style.background = "transparent";
                }}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: 18 }}>
            {!selected && tool !== "spritesheet" && tool !== "animate" ? (
              <div
                style={{
                  padding: "32px 16px",
                  textAlign: "center",
                  color: C.muted,
                  fontSize: 12,
                  lineHeight: 1.6,
                }}
              >
                Select a file from the list to begin.
              </div>
            ) : tool === "resize" && selected ? (
              <ResizePanel file={selected} onApply={applyToSelection} batchCount={selectionCount} />
            ) : tool === "trim" && selected ? (
              <TrimPanel file={selected} onApply={applyToSelection} batchCount={selectionCount} />
            ) : tool === "format" && selected ? (
              <FormatPanel
                file={selected}
                selectedFiles={files.filter((f) => selectedIds.includes(f.id))}
              />
            ) : tool === "palette" && selected ? (
              <PalettePanel file={selected} onApply={applyToSelection} batchCount={selectionCount} />
            ) : tool === "bgremove" && selected ? (
              <BgRemovePanel file={selected} onApply={applyToSelection} batchCount={selectionCount} />
            ) : tool === "pivot" && selected ? (
              <PivotPanel
                file={selected}
                files={files}
                selectedIds={selectedIds}
                onUpdateFile={updateFile}
              />
            ) : tool === "transform" && selected ? (
              <TransformPanel file={selected} onApply={applyToSelection} batchCount={selectionCount} />
            ) : tool === "spritesheet" ? (
              <SpriteSheetPanel files={files} onAddCanvas={addCanvas} fps={animFps} />
            ) : tool === "slice" && selected ? (
              <SlicePanel
                file={selected}
                onAddCanvas={addCanvas}
                onSelectFile={(id) => selectSingle(id)}
              />
            ) : tool === "animate" ? (
              <AnimatePanel
                files={files}
                fps={animFps}
                setFps={setAnimFps}
                playing={animPlaying}
                setPlaying={setAnimPlaying}
                currentFrame={animFrame}
                setCurrentFrame={setAnimFrame}
                onionSkin={animOnion}
                setOnionSkin={setAnimOnion}
                loop={animLoop}
                setLoop={setAnimLoop}
                dither={animDither}
                setDither={setAnimDither}
                onExportStrip={exportSpriteStrip}
                onExportGif={exportGif}
                onUpdateFile={updateFile}
                exporting={exporting}
              />
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}

// -- Small inline helpers ---------------------------------------------------

const Brand = () => (
  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
    <div
      style={{
        width: 24,
        height: 24,
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gridTemplateRows: "repeat(3, 1fr)",
        gap: 2,
      }}
    >
      {[1, 0, 1, 0, 1, 0, 1, 0, 1].map((v, i) => (
        <div key={i} style={{ background: v ? C.accent : C.surfaceHi2, borderRadius: 1 }} />
      ))}
    </div>
    <span
      style={{
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        fontSize: 15,
        fontWeight: 600,
        letterSpacing: "-0.02em",
        color: C.text,
      }}
    >
      spritekit
    </span>
    <span
      style={{
        fontSize: 10,
        color: C.muted,
        fontFamily: "ui-monospace, monospace",
        padding: "2px 6px",
        border: `1px solid ${C.border}`,
        borderRadius: 3,
        letterSpacing: "0.06em",
      }}
    >
      v1
    </span>
  </div>
);

const StatusBar = ({ children }) => (
  <div
    style={{
      height: 38,
      borderTop: `1px solid ${C.border}`,
      background: C.surface,
      display: "flex",
      alignItems: "center",
      padding: "0 16px",
      gap: 16,
      fontSize: 12,
      fontFamily: "ui-monospace, monospace",
      color: C.textDim,
    }}
  >
    {children}
  </div>
);
