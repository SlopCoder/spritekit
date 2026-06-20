// Central preview components used by the main canvas area.
//   * PreviewCanvas   — static image with checkerboard background
//   * AnimatedPreview — plays a sequence with onion skinning
//   * PivotPreview    — click-to-set anchor crosshair
//   * FrameStrip      — scrubbable thumbnails

import React, { useEffect, useMemo, useRef, useState } from "react";
import { C } from "../theme.js";

// -- PreviewCanvas --------------------------------------------------------

export const PreviewCanvas = ({ canvas, label }) => {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (!canvas) {
      setSrc(null);
      return;
    }
    try {
      setSrc(canvas.toDataURL("image/png"));
    } catch {
      setSrc(null);
    }
  }, [canvas]);

  if (!canvas) return null;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 0,
        minWidth: 0,
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          maxWidth: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 4,
          border: `1px solid ${C.border}`,
          borderRadius: 4,
          background: `repeating-conic-gradient(${C.checker2} 0% 25%, ${C.checker1} 0% 50%) 50% / 16px 16px`,
          boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
        }}
      >
        {src && (
          <img
            src={src}
            alt=""
            style={{
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
              imageRendering: "pixelated",
              display: "block",
            }}
          />
        )}
      </div>
      {label && (
        <span
          style={{
            fontSize: 11,
            color: C.muted,
            fontFamily: "ui-monospace, monospace",
            flexShrink: 0,
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
};

// -- AnimatedPreview ------------------------------------------------------

export const AnimatedPreview = ({ files, currentFrame, onionSkin }) => {
  const safeFrame = Math.min(currentFrame, files.length - 1);
  const current = files[safeFrame];
  const prev = safeFrame > 0 ? files[safeFrame - 1] : null;
  const next = safeFrame < files.length - 1 ? files[safeFrame + 1] : null;

  const [currentSrc, setCurrentSrc] = useState(null);
  const [prevSrc, setPrevSrc] = useState(null);
  const [nextSrc, setNextSrc] = useState(null);

  useEffect(() => {
    try {
      setCurrentSrc(current?.canvas.toDataURL("image/png") || null);
    } catch {
      setCurrentSrc(null);
    }
  }, [current]);

  useEffect(() => {
    if (!onionSkin) {
      setPrevSrc(null);
      setNextSrc(null);
      return;
    }
    try {
      setPrevSrc(prev?.canvas.toDataURL("image/png") || null);
      setNextSrc(next?.canvas.toDataURL("image/png") || null);
    } catch {
      setPrevSrc(null);
      setNextSrc(null);
    }
  }, [prev, next, onionSkin]);

  if (!current) return null;

  const imgStyle = {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    objectFit: "contain",
    imageRendering: "pixelated",
    display: "block",
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 0,
        minWidth: 0,
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          maxWidth: "100%",
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 4,
          border: `1px solid ${C.border}`,
          borderRadius: 4,
          background: `repeating-conic-gradient(${C.checker2} 0% 25%, ${C.checker1} 0% 50%) 50% / 16px 16px`,
          boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          position: "relative",
        }}
      >
        <div style={{ position: "relative", width: "100%", height: "100%" }}>
          {onionSkin && prevSrc && (
            <img
              src={prevSrc}
              alt=""
              style={{ ...imgStyle, opacity: 0.25, filter: "hue-rotate(-40deg)" }}
            />
          )}
          {onionSkin && nextSrc && (
            <img
              src={nextSrc}
              alt=""
              style={{ ...imgStyle, opacity: 0.25, filter: "hue-rotate(60deg)" }}
            />
          )}
          {currentSrc && <img src={currentSrc} alt="" style={imgStyle} />}
        </div>
      </div>
      <span
        style={{
          fontSize: 11,
          color: C.muted,
          fontFamily: "ui-monospace, monospace",
          flexShrink: 0,
        }}
      >
        frame {safeFrame + 1}/{files.length} · {current.canvas.width} ×{" "}
        {current.canvas.height}
      </span>
    </div>
  );
};

// -- PivotPreview ---------------------------------------------------------

export const PivotPreview = ({ canvas, pivotX, pivotY, onSetPivot }) => {
  const [src, setSrc] = useState(null);
  const containerRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    try {
      setSrc(canvas.toDataURL("image/png"));
    } catch {
      setSrc(null);
    }
  }, [canvas]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setContainerSize({
        w: entry.contentRect.width,
        h: entry.contentRect.height,
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Where the rendered image actually sits inside the container (object-fit
  // contain behavior, computed manually so we can map clicks back to image
  // coordinates).
  const { renderedW, renderedH, offsetX, offsetY } = useMemo(() => {
    const { w: cw, h: ch } = containerSize;
    const nw = canvas.width;
    const nh = canvas.height;
    if (!cw || !ch || !nw || !nh) {
      return { renderedW: 0, renderedH: 0, offsetX: 0, offsetY: 0 };
    }
    const imgAspect = nw / nh;
    const containerAspect = cw / ch;
    let rW, rH, oX, oY;
    if (imgAspect > containerAspect) {
      rW = cw;
      rH = cw / imgAspect;
      oX = 0;
      oY = (ch - rH) / 2;
    } else {
      rH = ch;
      rW = ch * imgAspect;
      oX = (cw - rW) / 2;
      oY = 0;
    }
    return { renderedW: rW, renderedH: rH, offsetX: oX, offsetY: oY };
  }, [containerSize, canvas.width, canvas.height]);

  const handleClick = (e) => {
    const el = containerRef.current;
    if (!el || !renderedW || !renderedH) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left - offsetX;
    const y = e.clientY - rect.top - offsetY;
    if (x < 0 || y < 0 || x > renderedW || y > renderedH) return;
    const imgX = Math.round((x / renderedW) * canvas.width);
    const imgY = Math.round((y / renderedH) * canvas.height);
    onSetPivot(imgX, imgY);
  };

  const crosshairX = offsetX + ((pivotX ?? canvas.width / 2) / canvas.width) * renderedW;
  const crosshairY = offsetY + ((pivotY ?? canvas.height / 2) / canvas.height) * renderedH;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 0,
        minWidth: 0,
      }}
    >
      <div
        ref={containerRef}
        onClick={handleClick}
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          maxWidth: "100%",
          width: "100%",
          padding: 4,
          border: `1px solid ${C.border}`,
          borderRadius: 4,
          background: `repeating-conic-gradient(${C.checker2} 0% 25%, ${C.checker1} 0% 50%) 50% / 16px 16px`,
          boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          position: "relative",
          cursor: "crosshair",
        }}
      >
        {src && (
          <img
            src={src}
            alt=""
            style={{
              position: "absolute",
              left: offsetX,
              top: offsetY,
              width: renderedW,
              height: renderedH,
              objectFit: "contain",
              imageRendering: "pixelated",
              display: "block",
              pointerEvents: "none",
            }}
          />
        )}
        {renderedW > 0 && (
          <>
            <div
              style={{
                position: "absolute",
                left: offsetX,
                width: renderedW,
                top: crosshairY,
                height: 1,
                background: C.accent,
                pointerEvents: "none",
                opacity: 0.7,
              }}
            />
            <div
              style={{
                position: "absolute",
                top: offsetY,
                height: renderedH,
                left: crosshairX,
                width: 1,
                background: C.accent,
                pointerEvents: "none",
                opacity: 0.7,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: crosshairX - 5,
                top: crosshairY - 5,
                width: 10,
                height: 10,
                borderRadius: 5,
                background: C.accent,
                border: "1.5px solid #fff",
                pointerEvents: "none",
                boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
              }}
            />
          </>
        )}
      </div>
      <span
        style={{
          fontSize: 11,
          color: C.muted,
          fontFamily: "ui-monospace, monospace",
          flexShrink: 0,
        }}
      >
        pivot: ({pivotX ?? Math.round(canvas.width / 2)},{" "}
        {pivotY ?? Math.round(canvas.height / 2)}) · {canvas.width} ×{" "}
        {canvas.height}
      </span>
    </div>
  );
};

// -- FrameStrip (scrubbable thumbnails for AnimatePanel) ------------------

export const FrameStrip = ({ files, current, onPick }) => (
  <div
    style={{
      display: "flex",
      gap: 4,
      padding: 6,
      background: C.bg,
      borderRadius: 4,
      border: `1px solid ${C.border}`,
      overflowX: "auto",
    }}
  >
    {files.map((f, i) => (
      <FrameStripCell
        key={f.id}
        file={f}
        index={i}
        active={i === current}
        onClick={() => onPick(i)}
      />
    ))}
  </div>
);

const FrameStripCell = ({ file, index, active, onClick }) => {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    try {
      setSrc(file.canvas.toDataURL("image/png"));
    } catch {
      setSrc(null);
    }
  }, [file.canvas]);
  return (
    <button
      onClick={onClick}
      style={{
        flexShrink: 0,
        width: 40,
        height: 40,
        background: `repeating-conic-gradient(${C.checker2} 0% 25%, ${C.checker1} 0% 50%) 50% / 8px 8px`,
        border: `2px solid ${active ? C.accent : C.border}`,
        borderRadius: 3,
        cursor: "pointer",
        padding: 0,
        position: "relative",
        overflow: "hidden",
      }}
      title={`Frame ${index + 1}`}
    >
      {src && (
        <img
          src={src}
          alt=""
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            imageRendering: "pixelated",
            display: "block",
          }}
        />
      )}
    </button>
  );
};
