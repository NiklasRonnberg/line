"use strict";

window.FollowTool = class {
  constructor(radius = 10, searchWindow = 35, smoothing = 0.62) {
    this.radius = radius;
    this.searchWindow = searchWindow;
    this.smoothing = smoothing;
    this.marker = null;
    this.normalized = null;
    this.segmentIndex = null;
    this.lineIndex = null;
  }

  closestOnSegment(cursor, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;

    if (!lengthSquared) {
      return {
        point: { x: start.x, y: start.y },
        distance: Math.hypot(cursor.x - start.x, cursor.y - start.y)
      };
    }

    const t = Math.max(
      0,
      Math.min(
        1,
        ((cursor.x - start.x) * dx + (cursor.y - start.y) * dy) /
          lengthSquared
      )
    );

    const point = {
      x: start.x + t * dx,
      y: start.y + t * dy
    };

    return {
      point,
      distance: Math.hypot(cursor.x - point.x, cursor.y - point.y)
    };
  }

  closed(points) {
    if (points.length < 4) {
      return false;
    }

    const first = points[0];
    const last = points[points.length - 1];

    return Math.hypot(first.x - last.x, first.y - last.y) < 0.01;
  }

  wrappedIndices(center, count, radius) {
    const indices = [];
    const used = new Set();

    for (let offset = -radius; offset <= radius; offset++) {
      const index = ((center + offset) % count + count) % count;

      if (!used.has(index)) {
        used.add(index);
        indices.push(index);
      }
    }

    return indices;
  }

  nearestLine(cursor, lines) {
    let best = null;

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const points = lines[lineIndex].points;

      if (points.length < 2) {
        continue;
      }

      for (let segmentIndex = 0; segmentIndex < points.length - 1; segmentIndex++) {
        const candidate = this.closestOnSegment(
          cursor,
          points[segmentIndex],
          points[segmentIndex + 1]
        );

        if (!best || candidate.distance < best.distance) {
          best = {
            ...candidate,
            lineIndex,
            segmentIndex
          };
        }
      }
    }

    return best;
  }

  follow(cursor, lines, initial = false) {
    if (!lines.length) {
      return false;
    }

    if (initial || this.lineIndex === null) {
      const hit = this.nearestLine(cursor, lines);

      if (!hit) {
        return false;
      }

      this.lineIndex = hit.lineIndex;
      this.segmentIndex = hit.segmentIndex;
      this.marker = hit.point;
    }

    const points = lines[this.lineIndex]?.points;

    if (!points || points.length < 2) {
      return false;
    }

    const segmentCount = points.length - 1;
    const isLoop = this.closed(points);
    const isNetwork = Boolean(lines[this.lineIndex]?.isNetwork);
    let indices;

    if (isNetwork && !initial) {
      indices = Array.from({ length: segmentCount }, (_, index) => index);
    } else if (initial) {
      indices = [this.segmentIndex];
    } else if (isLoop) {
      indices = this.wrappedIndices(
        this.segmentIndex,
        segmentCount,
        this.searchWindow
      );
    } else {
      indices = [];

      const firstIndex = Math.max(
        0,
        this.segmentIndex - this.searchWindow
      );

      const lastIndex = Math.min(
        segmentCount - 1,
        this.segmentIndex + this.searchWindow
      );

      for (let index = firstIndex; index <= lastIndex; index++) {
        indices.push(index);
      }
    }

    let best = null;

    for (const index of indices) {
      const candidate = this.closestOnSegment(
        cursor,
        points[index],
        points[index + 1]
      );

      if (!best || candidate.distance < best.distance) {
        best = {
          ...candidate,
          segmentIndex: index
        };
      }
    }

    if (!best) {
      return false;
    }

    this.segmentIndex = best.segmentIndex;

    if (!initial) {
      this.marker = {
        x: this.marker.x +
          (best.point.x - this.marker.x) * this.smoothing,
        y: this.marker.y +
          (best.point.y - this.marker.y) * this.smoothing
      };
    }

    if (isNetwork) {
      this.marker = best.point;
      this.normalized = LineGeometry.normalizedPosition(
        this.marker, LineGeometry.getBounds(points)
      );
      return true;
    }

    let localIndices;

    if (isLoop) {
      localIndices = this.wrappedIndices(
        this.segmentIndex,
        segmentCount,
        2
      );
    } else {
      const firstIndex = Math.max(0, this.segmentIndex - 2);
      const lastIndex = Math.min(
        segmentCount - 1,
        this.segmentIndex + 2
      );

      localIndices = Array.from(
        { length: lastIndex - firstIndex + 1 },
        (_, index) => firstIndex + index
      );
    }

    let projected = null;

    for (const index of localIndices) {
      const candidate = this.closestOnSegment(
        this.marker,
        points[index],
        points[index + 1]
      );

      if (!projected || candidate.distance < projected.distance) {
        projected = {
          ...candidate,
          segmentIndex: index
        };
      }
    }

    if (projected) {
      this.marker = projected.point;
      this.segmentIndex = projected.segmentIndex;
    }

    this.normalized = LineGeometry.normalizedPosition(
      this.marker,
      LineGeometry.getBounds(points)
    );

    return true;
  }

  clear() {
    this.marker = null;
    this.normalized = null;
    this.segmentIndex = null;
    this.lineIndex = null;
  }

  draw(ctx) {
    if (!this.marker) {
      return;
    }

    ctx.save();

    ctx.beginPath();
    ctx.arc(
      this.marker.x,
      this.marker.y,
      this.radius,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "rgba(0, 75, 82, 0.18)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#004b52";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      this.marker.x,
      this.marker.y,
      1.75,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#004b52";
    ctx.fill();

    ctx.restore();
  }
};
