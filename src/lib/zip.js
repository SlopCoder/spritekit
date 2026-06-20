// Minimal ZIP writer (stored / no compression). Implements just enough of
// the PKZIP spec to produce archives any unzipper can read.
//
// Used by:
//   * "Export ZIP" in the header (batch PNG download)
//   * FormatPanel batch export
//   * SpriteSheetPanel metadata exports (PNG + .json/.tres bundled)

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

// entries: [{ name: string, blob: Blob }]
// returns: Blob with MIME type "application/zip"
export const createZip = async (entries) => {
  const files = [];
  for (const e of entries) {
    const buf = new Uint8Array(await e.blob.arrayBuffer());
    files.push({ name: e.name, data: buf, crc: crc32(buf) });
  }
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBytes = encoder.encode(f.name);
    // Local file header (30 bytes + filename)
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0, true);
    lh.setUint16(8, 0, true);          // method = stored
    lh.setUint16(10, 0, true);
    lh.setUint16(12, 0, true);
    lh.setUint32(14, f.crc, true);
    lh.setUint32(18, f.data.length, true);
    lh.setUint32(22, f.data.length, true);
    lh.setUint16(26, nameBytes.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nameBytes, f.data);

    // Central directory entry (46 bytes + filename)
    const ce = new DataView(new ArrayBuffer(46));
    ce.setUint32(0, 0x02014b50, true);
    ce.setUint16(4, 20, true);
    ce.setUint16(6, 20, true);
    ce.setUint16(8, 0, true);
    ce.setUint16(10, 0, true);
    ce.setUint16(12, 0, true);
    ce.setUint16(14, 0, true);
    ce.setUint32(16, f.crc, true);
    ce.setUint32(20, f.data.length, true);
    ce.setUint32(24, f.data.length, true);
    ce.setUint16(28, nameBytes.length, true);
    ce.setUint16(30, 0, true);
    ce.setUint16(32, 0, true);
    ce.setUint16(34, 0, true);
    ce.setUint16(36, 0, true);
    ce.setUint32(38, 0, true);
    ce.setUint32(42, offset, true);
    central.push({ header: new Uint8Array(ce.buffer), name: nameBytes });
    offset += 30 + nameBytes.length + f.data.length;
  }
  const centralStart = offset;
  let centralSize = 0;
  for (const ce of central) {
    parts.push(ce.header, ce.name);
    centralSize += ce.header.length + ce.name.length;
  }
  // End of central directory record (22 bytes)
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(4, 0, true);
  eocd.setUint16(6, 0, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, centralStart, true);
  eocd.setUint16(20, 0, true);
  parts.push(new Uint8Array(eocd.buffer));
  return new Blob(parts, { type: "application/zip" });
};
