// Reusable UI primitives used across panels.

import React from "react";
import { C } from "../theme.js";

// -- Button ---------------------------------------------------------------

export const Btn = ({
  children, onClick, variant = "secondary",
  disabled, style, title, full,
}) => {
  const base = {
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
    fontSize: 13,
    fontWeight: 500,
    padding: "8px 14px",
    borderRadius: 6,
    cursor: disabled ? "not-allowed" : "pointer",
    transition: "background 120ms, border-color 120ms, color 120ms",
    border: "1px solid transparent",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    opacity: disabled ? 0.45 : 1,
    width: full ? "100%" : undefined,
    letterSpacing: "0.005em",
    ...style,
  };
  const variants = {
    primary: { background: C.accent, color: "#1a0a13", borderColor: C.accent },
    secondary: { background: C.surfaceHi, color: C.text, borderColor: C.border },
    ghost: { background: "transparent", color: C.textDim, borderColor: "transparent" },
    danger: { background: "transparent", color: C.danger, borderColor: C.border },
  };
  return (
    <button
      onClick={disabled ? undefined : onClick}
      title={title}
      style={{ ...base, ...variants[variant] }}
      onMouseEnter={(e) => {
        if (disabled) return;
        if (variant === "primary") e.currentTarget.style.background = "#ff8aaf";
        if (variant === "secondary") e.currentTarget.style.background = C.surfaceHi2;
        if (variant === "ghost") e.currentTarget.style.background = C.surfaceHi;
        if (variant === "danger") e.currentTarget.style.background = "#3d1a1a";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = variants[variant].background;
      }}
    >
      {children}
    </button>
  );
};

// -- Numeric input with label ---------------------------------------------

export const NumberField = ({
  label, value, onChange, min, max, step = 1, suffix, width = 80,
}) => (
  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
    <span
      style={{
        fontSize: 11,
        color: C.muted,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
      }}
    >
      {label}
    </span>
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          width,
          background: C.bg,
          color: C.text,
          border: `1px solid ${C.border}`,
          borderRadius: 4,
          padding: "6px 8px",
          fontFamily: "ui-monospace, SFMono-Regular, monospace",
          fontSize: 13,
          outline: "none",
        }}
        onFocus={(e) => (e.currentTarget.style.borderColor = C.accent)}
        onBlur={(e) => (e.currentTarget.style.borderColor = C.border)}
      />
      {suffix && (
        <span
          style={{
            fontSize: 12,
            color: C.muted,
            fontFamily: "ui-monospace, monospace",
          }}
        >
          {suffix}
        </span>
      )}
    </div>
  </label>
);

// -- Toggle switch --------------------------------------------------------

export const Toggle = ({ checked, onChange, label, hint }) => (
  <div
    onClick={() => onChange(!checked)}
    style={{
      display: "flex",
      alignItems: "flex-start",
      gap: 10,
      cursor: "pointer",
    }}
  >
    <span
      style={{
        width: 32,
        height: 18,
        borderRadius: 9,
        background: checked ? C.accent : C.surfaceHi2,
        position: "relative",
        transition: "background 120ms",
        flexShrink: 0,
        marginTop: 2,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: checked ? 16 : 2,
          width: 14,
          height: 14,
          borderRadius: 7,
          background: checked ? "#1a0a13" : C.text,
          transition: "left 120ms",
        }}
      />
    </span>
    <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 13, color: C.text }}>{label}</span>
      {hint && (
        <span style={{ fontSize: 11, color: C.muted, lineHeight: 1.4 }}>
          {hint}
        </span>
      )}
    </span>
  </div>
);

// -- Titled section -------------------------------------------------------

export const Section = ({ title, children, action }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <h3
        style={{
          fontSize: 11,
          color: C.muted,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          margin: 0,
          fontWeight: 600,
        }}
      >
        {title}
      </h3>
      {action}
    </div>
    {children}
  </div>
);

// -- Slider with label and value readout -----------------------------------

export const SliderRow = ({ label, value, min, max, onChange, unit, center }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <span
      style={{
        fontSize: 11,
        color: C.muted,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        minWidth: 70,
      }}
    >
      {label}
    </span>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ flex: 1, accentColor: C.accent }}
      onDoubleClick={() => center !== undefined && onChange(center)}
    />
    <span
      style={{
        fontFamily: "ui-monospace, monospace",
        fontSize: 13,
        color: value === center ? C.muted : C.text,
        minWidth: 42,
        textAlign: "right",
      }}
    >
      {value > 0 && center === 0 ? "+" : ""}
      {value}
      {unit}
    </span>
  </div>
);

// -- Shared button styles used by transform / animate panels --------------

export const animBtnStyle = {
  padding: "8px 12px",
  background: C.surfaceHi,
  color: C.text,
  border: `1px solid ${C.border}`,
  borderRadius: 4,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  fontSize: 12,
  fontFamily: "inherit",
};

export const selectorBtnStyle = {
  background: C.surfaceHi,
  border: `1px solid ${C.border}`,
  color: C.textDim,
  borderRadius: 3,
  padding: "2px 8px",
  fontSize: 10,
  cursor: "pointer",
  fontFamily: "ui-monospace, monospace",
  letterSpacing: "0.04em",
  textTransform: "uppercase",
};

export const transformBtnStyle = {
  padding: "10px 8px",
  background: C.surfaceHi,
  color: C.text,
  border: `1px solid ${C.border}`,
  borderRadius: 4,
  cursor: "pointer",
  fontSize: 12,
  fontFamily: "ui-monospace, monospace",
  fontWeight: 500,
};
