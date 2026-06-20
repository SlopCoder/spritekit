// Small misc helpers. No canvas, no React.

export const uid = () => Math.random().toString(36).slice(2, 10);

export const swapExt = (name, ext) => {
  const idx = name.lastIndexOf(".");
  return (idx === -1 ? name : name.slice(0, idx)) + "." + ext;
};

export const stripExt = (name) => {
  const idx = name.lastIndexOf(".");
  return idx === -1 ? name : name.slice(0, idx);
};

export const formatBytes = (n) => {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / (1024 * 1024)).toFixed(2) + " MB";
};

// Trigger a browser download for a Blob.
export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
