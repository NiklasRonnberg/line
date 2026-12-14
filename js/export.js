"use strict";
window.SVGExport = (() => {
  function save(lines, width, height, name) {
    const valid = lines.filter(line => Array.isArray(line.points) && line.points.length >= 2);
    if (!valid.length) throw new Error("No lines to export.");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    for (const line of valid) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const points = line.points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
      if (points.length < 2) continue;
      const commands = [`M ${points[0].x} ${points[0].y}`];
      for (const p of points.slice(1)) commands.push(`L ${p.x} ${p.y}`);
      if (line.isClosed) commands.push("Z");
      path.setAttribute("d", commands.join(" "));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#18181b");
      path.setAttribute("stroke-width", "6");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);
    }
    if (!svg.children.length) throw new Error("No valid lines to export.");
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(name.trim() || "untitled").replace(/[\\/:*?"<>|]/g, "-")}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return svg.children.length;
  }
  return { save };
})();
