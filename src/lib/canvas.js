// Basic canvas operations and image loading.

export const loadImage = (src) =>
  new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });

// File -> HTMLCanvasElement, via FileReader + data URL (works in sandboxed
// iframes where URL.createObjectURL might be blocked).
export const fileToCanvas = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = async () => {
      try {
        const img = await loadImage(reader.result);
        const c = document.createElement("canvas");
        c.width = img.naturalWidth || img.width || 1;
        c.height = img.naturalHeight || img.height || 1;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        resolve(c);
      } catch (e) {
        reject(e);
      }
    };
    reader.readAsDataURL(file);
  });

export const cloneCanvas = (src) => {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  c.getContext("2d").drawImage(src, 0, 0);
  return c;
};

export const canvasToBlob = (canvas, type = "image/png", quality) =>
  new Promise((res) => canvas.toBlob(res, type, quality));

// Resize, optionally with nearest-neighbor for pixel art.
export const resizeCanvas = (src, w, h, nearestNeighbor = false) => {
  const dst = document.createElement("canvas");
  dst.width = Math.max(1, Math.round(w));
  dst.height = Math.max(1, Math.round(h));
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = !nearestNeighbor;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, dst.width, dst.height);
  return dst;
};

// Pad src onto a w*h canvas, centered. Used by the GIF encoder when frames
// have differing sizes.
export const padCanvas = (src, w, h) => {
  if (src.width === w && src.height === h) return src;
  const dst = document.createElement("canvas");
  dst.width = w;
  dst.height = h;
  const ctx = dst.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const dx = Math.round((w - src.width) / 2);
  const dy = Math.round((h - src.height) / 2);
  ctx.drawImage(src, dx, dy);
  return dst;
};
