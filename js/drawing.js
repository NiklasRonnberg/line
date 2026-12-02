"use strict";

window.DrawingTool = class DrawingTool {
  constructor(onChange, closeThreshold = 30) {
    this.lines = [];
    this.activeLine = null;
    this.isDrawing = false;
    this.closeThreshold = closeThreshold;
    this.onChange = onChange;
  }

  start(point) {
    const line = {
      points: [point],
      isClosed: false
    };

    this.lines.push(line);
    this.activeLine = line;
    this.isDrawing = true;
    this.onChange();
  }

  move(point) {
    if (!this.isDrawing || !this.activeLine) {
      return;
    }

    const points = this.activeLine.points;
    const previous = points[points.length - 1];

    if (Math.hypot(point.x - previous.x, point.y - previous.y) >= 1.5) {
      points.push(point);
      this.onChange();
    }
  }

  stop() {
    if (!this.activeLine) {
      return;
    }

    this.isDrawing = false;

    const connectedExistingLine = this.connectOpenLineWithNewStroke(
      this.activeLine
    );

    if (!connectedExistingLine) {
      this.closeLoopIfNear(this.activeLine);
    }

    this.activeLine = null;
    this.onChange();
  }

  distance(first, second) {
    return Math.hypot(
      first.x - second.x,
      first.y - second.y
    );
  }

  connectOpenLineWithNewStroke(newLine) {
    if (newLine.points.length < 2) {
      return false;
    }

    const newStart = newLine.points[0];
    const newEnd = newLine.points[newLine.points.length - 1];

    for (const existingLine of this.lines) {
      if (
        existingLine === newLine ||
        existingLine.isClosed ||
        existingLine.points.length < 2
      ) {
        continue;
      }

      const existingStart = existingLine.points[0];
      const existingEnd = existingLine.points[existingLine.points.length - 1];

      const sameDirection =
        this.distance(newStart, existingStart) <= this.closeThreshold &&
        this.distance(newEnd, existingEnd) <= this.closeThreshold;

      const oppositeDirection =
        this.distance(newStart, existingEnd) <= this.closeThreshold &&
        this.distance(newEnd, existingStart) <= this.closeThreshold;

      if (!sameDirection && !oppositeDirection) {
        continue;
      }

      const existingPoints = existingLine.points.map(point => ({
        x: point.x,
        y: point.y
      }));

      let connectorPoints = newLine.points.map(point => ({
        x: point.x,
        y: point.y
      }));

      if (sameDirection) {
        connectorPoints.reverse();
      }

      connectorPoints[0] = {
        x: existingEnd.x,
        y: existingEnd.y
      };

      connectorPoints[connectorPoints.length - 1] = {
        x: existingStart.x,
        y: existingStart.y
      };

      existingLine.points = [
        ...existingPoints,
        ...connectorPoints.slice(1)
      ];

      const first = existingLine.points[0];
      const last = existingLine.points[existingLine.points.length - 1];

      if (this.distance(first, last) > 0) {
        existingLine.points.push({
          x: first.x,
          y: first.y
        });
      }

      existingLine.isClosed = true;

      const newLineIndex = this.lines.indexOf(newLine);

      if (newLineIndex !== -1) {
        this.lines.splice(newLineIndex, 1);
      }

      return true;
    }

    return false;
  }

  closeLoopIfNear(line) {
    const points = line.points;

    if (points.length < 3) {
      return;
    }

    const first = points[0];
    const last = points[points.length - 1];

    if (this.distance(last, first) <= this.closeThreshold) {
      points.push({
        x: first.x,
        y: first.y
      });

      line.isClosed = true;
    }
  }

  clear() {
    this.lines = [];
    this.activeLine = null;
    this.isDrawing = false;
    this.onChange();
  }

  draw(context) {
    const instrumentColors = [
      "#FF1493", "#39FF14", "#FFFF00", "#FF5F00",
      "#00E5FF", "#8A2BE2", "#FF3131", "#00FFB3",
      "#FF77D9", "#B6FF00", "#FFB800", "#3D5AFE",
      "#F500FF", "#00D46A", "#FF8A00", "#00B8FF"
    ];

    context.save();

    for (const [lineNumber, line] of this.lines.entries()) {
      if (!line.points.length) continue;
      const origin = line.points[0];
      context.save();
      context.font = "bold 60px monospace";
      context.textAlign = "left";
      context.textBaseline = "bottom";
      context.fillStyle = instrumentColors[lineNumber % instrumentColors.length];
      context.fillText(String(lineNumber + 1), origin.x + 8, origin.y - 8);
      context.restore();
    }

    context.strokeStyle = "#18181b";
    context.lineWidth = 6;
    context.lineCap = "round";
    context.lineJoin = "round";

    for (const line of this.lines) {
      const points = line.points;
      if (!points.length) continue;
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (let index = 1; index < points.length; index++) {
        context.lineTo(points[index].x, points[index].y);
      }
      context.stroke();
    }

    context.restore();
  }
};
