"use strict";

window.SVGImport = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SHAPES = new Set(["path", "polyline", "polygon", "line", "rect", "circle", "ellipse"]);
  const CONTAINERS = new Set(["svg", "g"]);
  const ATTRS = ["transform", "d", "points", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "rx", "ry", "cx", "cy", "r"];

  async function read(file, width, height) {
    if (!file || !/\.svg$/i.test(file.name)) {
      throw new Error("Choose an SVG (.svg) file.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("SVG file is too large (maximum 5 MB).");
    }

    const xml = new DOMParser().parseFromString(await file.text(), "image/svg+xml");
    if (xml.querySelector("parsererror") || xml.documentElement.localName !== "svg") {
      throw new Error("The SVG is not valid.");
    }

    // Build a geometry-only SVG. Do not insert untrusted SVG markup into the page.
    const root = document.createElementNS(SVG_NS, "svg");
    root.setAttribute("width", "1000");
    root.setAttribute("height", "1000");
    root.style.cssText = "position:fixed;left:-2000px;top:-2000px;visibility:hidden;pointer-events:none";
    const viewBox = xml.documentElement.getAttribute("viewBox");
    if (viewBox) root.setAttribute("viewBox", viewBox);
    else {
      const w = parseFloat(xml.documentElement.getAttribute("width")) || 1000;
      const h = parseFloat(xml.documentElement.getAttribute("height")) || 1000;
      root.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }

    const shapes = [];
    function copyGeometry(source, parent) {
      for (const child of source.children) {
        const tag = child.localName;
        if (!SHAPES.has(tag) && !CONTAINERS.has(tag)) continue;
        const copy = document.createElementNS(SVG_NS, tag);
        for (const attr of ATTRS) {
          if (child.hasAttribute(attr)) copy.setAttribute(attr, child.getAttribute(attr));
        }
        parent.appendChild(copy);
        if (SHAPES.has(tag)) shapes.push(copy);
        else copyGeometry(child, copy);
      }
    }
    copyGeometry(xml.documentElement, root);
    if (!shapes.length) throw new Error("No SVG paths or basic shapes found.");
    document.body.appendChild(root);

    try {
      const rootMatrix = root.getScreenCTM();
      if (!rootMatrix) throw new Error("Could not read SVG geometry.");
      const inverse = rootMatrix.inverse();
      const lines = [];
      for (const shape of shapes.slice(0, 127)) {
        if (typeof shape.getTotalLength !== "function") continue;
        let length;
        try { length = shape.getTotalLength(); } catch { continue; }
        if (!Number.isFinite(length) || length < 0.01) continue;
        const matrix = inverse.multiply(shape.getScreenCTM());
        const steps = Math.max(1, Math.min(2000, Math.ceil(length / 3)));
        const points = [];
        for (let i = 0; i <= steps; i++) {
          const p = shape.getPointAtLength(length * i / steps);
          const mapped = new DOMPoint(p.x, p.y).matrixTransform(matrix);
          points.push({ x: mapped.x, y: mapped.y });
        }
        const first = points[0];
        const last = points[points.length - 1];
        const isClosed = shape.localName === "polygon" ||
          shape.localName === "rect" || shape.localName === "circle" ||
          shape.localName === "ellipse" ||
          Math.hypot(first.x - last.x, first.y - last.y) < 0.01;
        if (isClosed && Math.hypot(first.x - last.x, first.y - last.y) > 0.01) {
          points.push({ ...first });
        }
        lines.push({ points, isClosed });
      }
      if (!lines.length) throw new Error("No usable lines found in the SVG.");

      const all = lines.flatMap(line => line.points);
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      for (const p of all) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      const margin = 0.1;
      const scale = Math.min(
        width * (1 - 2 * margin) / Math.max(maxX - minX, 1),
        height * (1 - 2 * margin) / Math.max(maxY - minY, 1)
      );
      const offsetX = (width - (maxX - minX) * scale) / 2;
      const offsetY = (height - (maxY - minY) * scale) / 2;
      for (const line of lines) {
        line.points = line.points.map(p => ({
          x: (p.x - minX) * scale + offsetX,
          y: (p.y - minY) * scale + offsetY
        }));
      }
      return lines;
    } finally {
      root.remove();
    }
  }

  return { read };
})();
