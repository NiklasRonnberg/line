"use strict";
window.SaveLoad = (() => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function write16(view, offset, value) { view.setUint16(offset, value, true); }
  function write32(view, offset, value) { view.setUint32(offset, value, true); }

  function createZip(fileName, text) {
    const name = encoder.encode(fileName);
    const data = encoder.encode(text);
    const checksum = crc32(data);
    const localSize = 30 + name.length + data.length;
    const centralSize = 46 + name.length;
    const output = new Uint8Array(localSize + centralSize + 22);
    const view = new DataView(output.buffer);

    write32(view, 0, 0x04034b50); write16(view, 4, 20); write16(view, 6, 0x0800);
    write16(view, 8, 0); write16(view, 10, 0); write16(view, 12, 0);
    write32(view, 14, checksum); write32(view, 18, data.length); write32(view, 22, data.length);
    write16(view, 26, name.length); write16(view, 28, 0);
    output.set(name, 30); output.set(data, 30 + name.length);

    const central = localSize;
    write32(view, central, 0x02014b50); write16(view, central + 4, 20); write16(view, central + 6, 20);
    write16(view, central + 8, 0x0800); write16(view, central + 10, 0); write16(view, central + 12, 0);
    write16(view, central + 14, 0); write32(view, central + 16, checksum); write32(view, central + 20, data.length);
    write32(view, central + 24, data.length); write16(view, central + 28, name.length); write16(view, central + 30, 0);
    write16(view, central + 32, 0); write16(view, central + 34, 0); write16(view, central + 36, 0);
    write32(view, central + 38, 0); write32(view, central + 42, 0); output.set(name, central + 46);

    const end = central + centralSize;
    write32(view, end, 0x06054b50); write16(view, end + 4, 0); write16(view, end + 6, 0);
    write16(view, end + 8, 1); write16(view, end + 10, 1); write32(view, end + 12, centralSize);
    write32(view, end + 16, central); write16(view, end + 20, 0);

    return new Blob([output], { type: "application/zip" });
  }

  function readStoredZip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x04034b50) throw new Error("This is not a valid project ZIP file.");
    if (view.getUint16(8, true) !== 0) throw new Error("The ZIP must contain an uncompressed project.json file.");
    const size = view.getUint32(18, true);
    const nameLength = view.getUint16(26, true);
    const extraLength = view.getUint16(28, true);
    const start = 30 + nameLength + extraLength;
    return decoder.decode(bytes.slice(start, start + size));
  }

  function safeFileName(name) {
    const cleaned = name.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").replace(/[. ]+$/g, "");
    return cleaned || "untitled";
  }

  function serialize(lines, width, height, name) {
    return {
      format: "draw-follow-lines",
      version: 1,
      name: name.trim(),
      lines: lines.map(line => ({
        isClosed: Boolean(line.isClosed),
        points: line.points.map(point => ({
          x: width ? point.x / width : 0,
          y: height ? point.y / height : 0
        }))
      }))
    };
  }

  function deserialize(project, width, height) {
    if (project.format !== "draw-follow-lines" || project.version !== 1 || !Array.isArray(project.lines)) {
      throw new Error("The ZIP does not contain a compatible line project.");
    }
    return {
      name: typeof project.name === "string" ? project.name : "",
      lines: project.lines.map(line => ({
        isClosed: Boolean(line.isClosed),
        points: line.points.map(point => ({
          x: Number(point.x) * width,
          y: Number(point.y) * height
        }))
      }))
    };
  }

  function save(lines, width, height, name) {
    const project = serialize(lines, width, height, name);
    const blob = createZip("project.json", JSON.stringify(project, null, 2));
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeFileName(name)}.zip`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function load(file, width, height) {
    if (!file || !file.name.toLowerCase().endsWith(".zip")) throw new Error("Choose a ZIP file created with Save.");
    const json = readStoredZip(await file.arrayBuffer());
    return deserialize(JSON.parse(json), width, height);
  }

  return { save, load };
})();
