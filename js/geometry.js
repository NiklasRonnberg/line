"use strict";

window.LineGeometry = (() => {
  function getBounds(points) {
    if (!points.length) return null;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const point of points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }

    return { minX, maxX, minY, maxY };
  }

  function normalizedPosition(point, bounds) {
    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxY - bounds.minY;

    const x = width === 0 ? 0 : ((point.x - bounds.minX) / width) * 100;
    // Canvas y grows downward, so the lowest point is 0 and highest is 100.
    const y = height === 0 ? 0 : ((bounds.maxY - point.y) / height) * 100;

    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y))
    };
  }

  function nearestPointOnSegment(point, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      return { x: start.x, y: start.y };
    }

    const t = Math.max(0, Math.min(1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared
    ));

    return {
      x: start.x + t * dx,
      y: start.y + t * dy
    };
  }

  function nearestPointOnPolyline(point, points) {
    if (!points.length) return null;
    if (points.length === 1) {
      return { point: { ...points[0] }, distance: Math.hypot(point.x - points[0].x, point.y - points[0].y) };
    }

    let nearest = null;
    let smallestDistance = Infinity;

    for (let i = 0; i < points.length - 1; i += 1) {
      const candidate = nearestPointOnSegment(point, points[i], points[i + 1]);
      const distance = Math.hypot(point.x - candidate.x, point.y - candidate.y);

      if (distance < smallestDistance) {
        smallestDistance = distance;
        nearest = candidate;
      }
    }

    return { point: nearest, distance: smallestDistance };
  }

  return { getBounds, normalizedPosition, nearestPointOnPolyline };
})();
