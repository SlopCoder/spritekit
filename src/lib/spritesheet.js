// Pack frames into a sprite sheet, or slice a sheet back into frames.

export const buildSpriteSheet = (canvases, cellW, cellH, cols, padding = 0) => {
  const rows = Math.ceil(canvases.length / cols);
  const out = document.createElement("canvas");
  out.width = cols * cellW + (cols + 1) * padding;
  out.height = rows * cellH + (rows + 1) * padding;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  canvases.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padding + col * (cellW + padding);
    const y = padding + row * (cellH + padding);
    // Center each canvas in its cell.
    const dx = x + Math.round((cellW - c.width) / 2);
    const dy = y + Math.round((cellH - c.height) / 2);
    ctx.drawImage(c, dx, dy);
  });
  return out;
};

export const sliceSheet = (src, cellW, cellH, padding = 0) => {
  const frames = [];
  const cols = Math.max(1, Math.floor((src.width + padding) / (cellW + padding)));
  const rows = Math.max(1, Math.floor((src.height + padding) / (cellH + padding)));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padding + c * (cellW + padding);
      const y = padding + r * (cellH + padding);
      const frame = document.createElement("canvas");
      frame.width = cellW;
      frame.height = cellH;
      frame.getContext("2d")
        .drawImage(src, x, y, cellW, cellH, 0, 0, cellW, cellH);
      frames.push(frame);
    }
  }
  return frames;
};
