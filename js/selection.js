"use strict";
window.LineSelection = class LineSelection {
  constructor() {
    this.selected = new Set();
    this.start = null;
    this.end = null;
    this.pointerId = null;
  }

  reset() {
    this.selected.clear();
    this.start = null;
    this.end = null;
    this.pointerId = null;
  }

  begin(point, pointerId) {
    this.selected.clear();
    this.start = point;
    this.end = point;
    this.pointerId = pointerId;
  }

  move(point, pointerId) {
    if (this.pointerId === pointerId) this.end = point;
  }

  rectangle() {
    if (!this.start || !this.end) return null;
    return {
      left: Math.min(this.start.x, this.end.x),
      right: Math.max(this.start.x, this.end.x),
      top: Math.min(this.start.y, this.end.y),
      bottom: Math.max(this.start.y, this.end.y)
    };
  }

  intersects(line, rect) {
    const inside = p => p.x >= rect.left && p.x <= rect.right &&
      p.y >= rect.top && p.y <= rect.bottom;
    const points = line.points;
    if (points.some(inside)) return true;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const p = [-dx, dx, -dy, dy];
      const q = [a.x - rect.left, rect.right - a.x,
        a.y - rect.top, rect.bottom - a.y];
      let low = 0, high = 1;
      let valid = true;
      for (let j = 0; j < 4; j++) {
        if (p[j] === 0) {
          if (q[j] < 0) { valid = false; break; }
        } else {
          const t = q[j] / p[j];
          if (p[j] < 0) low = Math.max(low, t);
          else high = Math.min(high, t);
        }
      }
      if (valid && low <= high) return true;
    }
    return false;
  }

  finish(point, pointerId, lines) {
    if (this.pointerId !== pointerId) return false;
    this.end = point;
    const rect = this.rectangle();
    this.selected.clear();
    if (rect && rect.right - rect.left >= 3 && rect.bottom - rect.top >= 3) {
      for (const line of lines) {
        if (this.intersects(line, rect)) this.selected.add(line);
      }
    }
    this.start = null;
    this.end = null;
    this.pointerId = null;
    return true;
  }

  deleteSelected(lines) {
    const remaining = lines.filter(line => !this.selected.has(line));
    const removed = lines.length - remaining.length;
    this.reset();
    return { remaining, removed };
  }

  join(lines) {
    const chosen = lines.filter(line => this.selected.has(line) && line.points.length >= 2);
    if (chosen.length < 2) return { lines, joined: 0 };
    const epsilon = 4;
    const segments = [];
    for (const line of chosen) {
      for (let i = 1; i < line.points.length; i++) {
        const a = line.points[i - 1], b = line.points[i];
        if (Math.hypot(a.x - b.x, a.y - b.y) > 0.001) {
          segments.push({ a, b, cuts: [{ t: 0, p: a }, { t: 1, p: b }] });
        }
      }
    }
    const project = (p, s) => {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx +
        (p.y - s.a.y) * dy) / (dx * dx + dy * dy)));
      const q = { x: s.a.x + t * dx, y: s.a.y + t * dy };
      return { t, q, distance: Math.hypot(p.x - q.x, p.y - q.y) };
    };
    for (let i = 0; i < segments.length; i++) {
      for (let j = i + 1; j < segments.length; j++) {
        const a = segments[i], b = segments[j];
        const rx = a.b.x - a.a.x, ry = a.b.y - a.a.y;
        const sx = b.b.x - b.a.x, sy = b.b.y - b.a.y;
        const cross = rx * sy - ry * sx;
        if (Math.abs(cross) > 1e-8) {
          const t = ((b.a.x - a.a.x) * sy - (b.a.y - a.a.y) * sx) / cross;
          const u = ((b.a.x - a.a.x) * ry - (b.a.y - a.a.y) * rx) / cross;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            const p = { x: a.a.x + t * rx, y: a.a.y + t * ry };
            a.cuts.push({ t, p });
            b.cuts.push({ t: u, p });
          }
        }
        for (const p of [a.a, a.b]) {
          const hit = project(p, b);
          if (hit.distance <= epsilon) {
            a.cuts.push({ t: project(hit.q, a).t, p: hit.q });
            b.cuts.push({ t: hit.t, p: hit.q });
          }
        }
        for (const p of [b.a, b.b]) {
          const hit = project(p, a);
          if (hit.distance <= epsilon) {
            a.cuts.push({ t: hit.t, p: hit.q });
            b.cuts.push({ t: project(hit.q, b).t, p: hit.q });
          }
        }
      }
    }
    const nodes = [];
    const edges = [];
    const nodeFor = p => {
      let best = -1, distance = epsilon;
      for (let i = 0; i < nodes.length; i++) {
        const d = Math.hypot(nodes[i].x - p.x, nodes[i].y - p.y);
        if (d < distance) { best = i; distance = d; }
      }
      if (best >= 0) return best;
      nodes.push({ x: p.x, y: p.y, links: [] });
      return nodes.length - 1;
    };
    const uniqueEdges = new Set();
    for (const segment of segments) {
      segment.cuts.sort((a, b) => a.t - b.t);
      for (let i = 1; i < segment.cuts.length; i++) {
        const a = nodeFor(segment.cuts[i - 1].p);
        const b = nodeFor(segment.cuts[i].p);
        if (a === b) continue;
        const key = [Math.min(a, b), Math.max(a, b)].join(':');
        if (uniqueEdges.has(key)) continue;
        uniqueEdges.add(key);
        const id = edges.length;
        edges.push({ a, b });
        nodes[a].links.push(id);
        nodes[b].links.push(id);
      }
    }
    if (!edges.length) return { lines, joined: 0 };
    const seen = new Set(), stack = [edges[0].a];
    while (stack.length) {
      const v = stack.pop();
      if (seen.has(v)) continue;
      seen.add(v);
      for (const id of nodes[v].links) {
        const e = edges[id];
        stack.push(e.a === v ? e.b : e.a);
      }
    }
    if (seen.size !== nodes.filter(n => n.links.length).length) {
      return { lines, joined: 0 };
    }

    const visited = new Set();
    const output = [];
    const walk = v => {
      output.push({ x: nodes[v].x, y: nodes[v].y });
      for (const id of nodes[v].links) {
        if (visited.has(id)) continue;
        visited.add(id);
        const edge = edges[id];
        const next = edge.a === v ? edge.b : edge.a;
        walk(next);
        output.push({ x: nodes[v].x, y: nodes[v].y });
      }
    };
    walk(edges[0].a);
    const first = lines.findIndex(line => this.selected.has(line));
    const result = lines.filter(line => !this.selected.has(line));
    result.splice(first, 0, { points: output, isClosed: true, isNetwork: true });
    this.reset();
    return { lines: result, joined: chosen.length - 1 };
  }

  draw(ctx, lines) {
    ctx.save();
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#3157ff";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const line of lines) {
      if (!this.selected.has(line) || !line.points.length) continue;
      ctx.beginPath();
      ctx.moveTo(line.points[0].x, line.points[0].y);
      for (const p of line.points.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    const rect = this.rectangle();
    if (rect) {
      ctx.fillStyle = "rgba(49, 87, 255, .12)";
      ctx.strokeStyle = "#3157ff";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.fillRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
      ctx.strokeRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    }
    ctx.restore();
  }
};
