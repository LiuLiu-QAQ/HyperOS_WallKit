(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.WallpaperZip = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8");

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(data) {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i += 1) {
      crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function concatBytes(parts) {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }

  function u16(view, offset, value) {
    view.setUint16(offset, value, true);
  }

  function u32(view, offset, value) {
    view.setUint32(offset, value, true);
  }

  function dosDateTime(date) {
    const d = date instanceof Date ? date : new Date();
    const year = Math.max(1980, d.getFullYear());
    const dosTime =
      ((d.getHours() & 0x1f) << 11) |
      ((d.getMinutes() & 0x3f) << 5) |
      ((Math.floor(d.getSeconds() / 2)) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((d.getMonth() + 1) & 0x0f) << 5) |
      (d.getDate() & 0x1f);
    return [dosTime, dosDate];
  }

  function normalizeName(name) {
    const value = String(name || "").replace(/\\/g, "/");
    if (!value || value.startsWith("/") || value.includes("\0")) {
      throw new Error("Invalid ZIP entry name");
    }
    if (value.split("/").some((part) => part === "..")) {
      throw new Error("Invalid ZIP entry name");
    }
    return value;
  }

  function createZip(files, options) {
    const opts = options || {};
    const list = Array.from(files || []);
    if (list.length > 0xffff) {
      throw new Error("Too many files for ZIP32");
    }

    const [dosTime, dosDate] = dosDateTime(opts.date);
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;

    for (const file of list) {
      const name = normalizeName(file.name);
      const nameBytes = encoder.encode(name);
      const source =
        file.data instanceof Uint8Array
          ? file.data
          : new Uint8Array(file.data || []);
      if (source.length > 0xffffffff) {
        throw new Error("File is too large for ZIP32: " + name);
      }

      const crc = crc32(source);
      const local = new Uint8Array(30 + nameBytes.length + source.length);
      const lv = new DataView(local.buffer);
      u32(lv, 0, 0x04034b50);
      u16(lv, 4, 20);
      u16(lv, 6, 0x0800);
      u16(lv, 8, 0);
      u16(lv, 10, dosTime);
      u16(lv, 12, dosDate);
      u32(lv, 14, crc);
      u32(lv, 18, source.length);
      u32(lv, 22, source.length);
      u16(lv, 26, nameBytes.length);
      u16(lv, 28, 0);
      local.set(nameBytes, 30);
      local.set(source, 30 + nameBytes.length);
      localParts.push(local);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      u32(cv, 0, 0x02014b50);
      u16(cv, 4, 20);
      u16(cv, 6, 20);
      u16(cv, 8, 0x0800);
      u16(cv, 10, 0);
      u16(cv, 12, dosTime);
      u16(cv, 14, dosDate);
      u32(cv, 16, crc);
      u32(cv, 20, source.length);
      u32(cv, 24, source.length);
      u16(cv, 28, nameBytes.length);
      u16(cv, 30, 0);
      u16(cv, 32, 0);
      u16(cv, 34, 0);
      u16(cv, 36, 0);
      u32(cv, 38, 0);
      u32(cv, 42, localOffset);
      central.set(nameBytes, 46);
      centralParts.push(central);

      localOffset += local.length;
    }

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    u32(ev, 0, 0x06054b50);
    u16(ev, 4, 0);
    u16(ev, 6, 0);
    u16(ev, 8, list.length);
    u16(ev, 10, list.length);
    u32(ev, 12, centralSize);
    u32(ev, 16, localOffset);
    u16(ev, 20, 0);

    return concatBytes(localParts.concat(centralParts, [end]));
  }

  async function inflateRaw(data) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Current WebView does not support deflate decompression");
    }
    const stream = new Blob([data])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZip(buffer) {
    const bytes =
      buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
    if (bytes.length < 22) {
      throw new Error("Not a valid ZIP file");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    let eocd = -1;
    const min = Math.max(0, bytes.length - 22 - 0xffff);
    for (let i = bytes.length - 22; i >= min; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) {
      throw new Error("Not a valid ZIP file: end record not found");
    }

    const total = view.getUint16(eocd + 10, true);
    const centralSize = view.getUint32(eocd + 12, true);
    const centralOffset = view.getUint32(eocd + 16, true);
    if (
      total === 0xffff ||
      centralSize === 0xffffffff ||
      centralOffset === 0xffffffff
    ) {
      throw new Error("ZIP64 is not supported");
    }

    const entries = [];
    let p = centralOffset;
    for (let i = 0; i < total; i += 1) {
      if (view.getUint32(p, true) !== 0x02014b50) {
        throw new Error("Corrupt ZIP central directory");
      }
      const flags = view.getUint16(p + 8, true);
      const method = view.getUint16(p + 10, true);
      const compressedSize = view.getUint32(p + 20, true);
      const uncompressedSize = view.getUint32(p + 24, true);
      const nameLength = view.getUint16(p + 28, true);
      const extraLength = view.getUint16(p + 30, true);
      const commentLength = view.getUint16(p + 32, true);
      const localOffset = view.getUint32(p + 42, true);
      const name = decoder
        .decode(bytes.subarray(p + 46, p + 46 + nameLength))
        .replace(/\\/g, "/");
      p += 46 + nameLength + extraLength + commentLength;

      if (name.endsWith("/")) {
        continue;
      }
      if (flags & 0x0001) {
        throw new Error("Encrypted ZIP entries are not supported");
      }
      if (localOffset + 30 > bytes.length) {
        throw new Error("Corrupt ZIP local header");
      }
      if (view.getUint32(localOffset, true) !== 0x04034b50) {
        throw new Error("Corrupt ZIP local header");
      }
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      if (dataOffset + compressedSize > bytes.length) {
        throw new Error("Corrupt ZIP entry data");
      }

      let data = bytes.subarray(dataOffset, dataOffset + compressedSize);
      if (method === 8) {
        data = await inflateRaw(data);
        if (uncompressedSize && data.length !== uncompressedSize) {
          throw new Error("ZIP entry size mismatch: " + name);
        }
      } else if (method !== 0) {
        throw new Error("Unsupported ZIP compression method: " + method);
      }
      entries.push({ name, data });
    }
    return entries;
  }

  return {
    crc32,
    createZip,
    readZip,
  };
});
