"use strict";

(() => {
  const canvas = document.getElementById("drawingCanvas");
  const ctx = canvas.getContext("2d");

  const drawButton = document.getElementById("drawButton");
  const followButton = document.getElementById("followButton");
  const clearButton = document.getElementById("clearButton");
  const infoButton = document.getElementById("infoButton");
  const selectButton = document.getElementById("selectButton");
  const joinButton = document.getElementById("joinButton");
  const drawSubtools = document.getElementById("drawSubtools");
  const infoDialog = document.getElementById("infoDialog");
  const closeInfoButton = document.getElementById("closeInfoButton");

  const coordinates = document.getElementById("coordinates");
  const status = document.getElementById("status");
  const loadButton = document.getElementById("loadButton");
  const saveButton = document.getElementById("saveButton");
  const loadInput = document.getElementById("loadInput");
  const projectName = document.getElementById("projectName");
  const importButton = document.getElementById("importButton");
  const exportButton = document.getElementById("exportButton");
  const importInput = document.getElementById("importInput");
  const importToolbar = document.querySelector(".import-toolbar");

  let mode = "draw";
  let ratio = 1;

  let isFollowing = false;
  let followPointerId = null;
  let midiReady = false;
  const midiIndicator = document.getElementById("midiIndicator");
  function showMIDIState(name) {
    midiReady = Boolean(name);
    midiIndicator.textContent = name ? `MIDI CONNECTED: ${name}` : "MIDI NOT CONNECTED";
    midiIndicator.classList.toggle("connected", midiReady);
  }

  const drawing = new DrawingTool(render);
  const following = new FollowTool(14);
  const selection = new LineSelection();

  function resize() {
    ratio = devicePixelRatio || 1;

    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);

    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;

    render();
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }

  function hideCoordinates() {
    coordinates.value = "x: -- | y: --";
  }

  async function ensureMIDI() {
    try {
      const name = await XYTransport.connect();

      showMIDIState(name);

      return true;
    } catch (error) {
      showMIDIState(null);
      console.warn("MIDI unavailable; following remains enabled:", error);

      return false;
    }
  }

  function updateFollow(position, initial = false) {
    const foundLine = following.follow(
      position,
      drawing.lines,
      initial
    );

    if (foundLine) {
      const { x, y } = following.normalized;

      coordinates.value =
        `x: ${x.toFixed(1)} | y: ${y.toFixed(1)}`;

      if (initial) {
        XYTransport.selectLine(following.lineIndex + 1);
      }

      XYTransport.send(x, y);
    } else {
      hideCoordinates();
    }

    render();
  }

  function stopFollowing() {
    if (!isFollowing) {
      return;
    }

    isFollowing = false;

    if (
      followPointerId !== null &&
      canvas.hasPointerCapture(followPointerId)
    ) {
      canvas.releasePointerCapture(followPointerId);
    }

    followPointerId = null;

    following.clear();
    XYTransport.release();

    hideCoordinates();
    render();
  }

  function setMode(newMode) {
    if (isFollowing) {
      stopFollowing();
    }

    mode = newMode;

    drawButton.classList.toggle("active", mode === "draw" || mode === "select");
    drawSubtools.hidden = mode === "follow";
    followButton.classList.toggle("active", mode === "follow");
    selectButton.classList.toggle("active", mode === "select");
    if (mode !== "select") selection.start = selection.end = null;

    canvas.style.cursor = mode === "draw"
      ? "crosshair"
      : "default";

    following.clear();
    hideCoordinates();

    status.textContent = mode === "draw"
      ? "Draw a new line."
      : "Click and hold, then move the mouse to follow a line.";

    render();
  }


  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function render() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);

    drawing.draw(ctx);
    following.draw(ctx);
    selection.draw(ctx, drawing.lines);
  }

  canvas.addEventListener("pointerdown", (event) => {
    const position = point(event);

    canvas.setPointerCapture(event.pointerId);

    if (mode === "select") {
      selection.begin(position, event.pointerId);
      render();
      return;
    }

    // Draw mode
    if (mode === "draw") {
      drawing.start(position);
      return;
    }

    // Follow mode
    const hasDrawableLine = drawing.lines.some(
      line => line.points.length > 1
    );

    if (!hasDrawableLine) {
      return;
    }

    if (!midiReady) void ensureMIDI();

    isFollowing = true;
    followPointerId = event.pointerId;

    updateFollow(position, true);
    XYTransport.press();
  });

  canvas.addEventListener("pointermove", (event) => {
    const position = point(event);

    if (mode === "select") {
      selection.move(position, event.pointerId);
      render();
      return;
    }
    if (mode === "draw") {
      drawing.move(position);
      return;
    }

    if (
      isFollowing &&
      event.pointerId === followPointerId
    ) {
      updateFollow(position);
    }
  });

  canvas.addEventListener("pointerup", (event) => {
    if (mode === "select") {
      if (selection.finish(point(event), event.pointerId, drawing.lines)) {
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        if (selection.selected.size === 0) {
          setMode("draw");
          status.textContent = "SELECTION CLEARED.";
        } else {
          status.textContent = `${selection.selected.size} LINE(S) SELECTED.`;
          render();
        }
      }
      return;
    }
    if (mode === "draw") {
      drawing.stop();

      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }

      return;
    }

    if (event.pointerId === followPointerId) {
      stopFollowing();
    }
  });

  canvas.addEventListener("pointercancel", (event) => {
    if (mode === "select") {
      selection.start = selection.end = null;
      selection.pointerId = null;
      render();
      return;
    }
    if (mode === "draw") {
      drawing.stop();
      return;
    }

    if (event.pointerId === followPointerId) {
      stopFollowing();
    }
  });

  selectButton.addEventListener("click", () => setMode("select"));
  let joinFlashTimer;
  joinButton.addEventListener("click", () => {
    clearTimeout(joinFlashTimer);

    joinButton.classList.add("flash");

    joinFlashTimer = setTimeout(() => {
        joinButton.classList.remove("flash");
    }, 500);
    if (isFollowing) stopFollowing();
    const result = selection.join(drawing.lines);
    if (result.joined) {
      drawing.lines = result.lines;
      following.clear();
    }
    selection.reset();
    setMode("draw");
    selectButton.classList.remove("active");
    selectButton.blur();
    status.textContent = result.joined
      ? `JOINED ${result.joined + 1} STROKES INTO CONNECTED PATHS.`
      : "SELECT TWO OR MORE LINES WITH NEARBY ENDS TO JOIN.";
  });
  infoButton.addEventListener("click", () => infoDialog.showModal());
  closeInfoButton.addEventListener("click", () => infoDialog.close());
  drawButton.addEventListener("click", () => {
    setMode("draw");
  });

  followButton.addEventListener("click", () => {
    setMode("follow");
    if (!midiReady) void ensureMIDI();
  });

  async function loadProject(file) {
    try {
      if (isFollowing) {
        stopFollowing();
      }

      const project = await SaveLoad.load(
        file,
        innerWidth,
        innerHeight
      );
      selection.reset();
      drawing.lines = project.lines;
      projectName.value = project.name;
      drawing.activeLine = null;
      drawing.isDrawing = false;
      following.clear();
      hideCoordinates();
      status.textContent = `Loaded ${drawing.lines.length} line(s).`;
      render();
    } catch (error) {
      status.textContent = error.message;
      console.error(error);
    }
  }

  async function importSVG(file) {
    if (!file) return;
    try {
      if (isFollowing) stopFollowing();
      drawing.stop();
      const imported = await SVGImport.read(file, innerWidth, innerHeight);
      if (drawing.lines.length + imported.length > 127) {
        throw new Error("Maximum 127 lines supported by MIDI Program Change.");
      }
      drawing.lines.push(...imported);
      following.clear();
      hideCoordinates();
      status.textContent = `Imported ${imported.length} line(s) from SVG.`;
      render();
    } catch (error) {
      status.textContent = error.message;
      console.error(error);
    }
  }

  importButton.addEventListener("click", () => importInput.click());
  exportButton.addEventListener("click", () => {
    try {
      const count = SVGExport.save(drawing.lines, innerWidth, innerHeight, projectName.value);
      status.textContent = `Exported ${count} line(s) as SVG.`;
    } catch (error) {
      status.textContent = error.message;
      console.error(error);
    }
  });
  importInput.addEventListener("change", async () => {
    await importSVG(importInput.files[0]);
    importInput.value = "";
  });
  addEventListener("dragover", event => {
    if ([...event.dataTransfer.types].includes("Files")) {
      event.preventDefault();
      importToolbar.classList.add("dragging");
    }
  });
  addEventListener("dragleave", event => {
    if (!event.relatedTarget) importToolbar.classList.remove("dragging");
  });
  addEventListener("drop", async event => {
    const file = [...event.dataTransfer.files].find(f => /\.svg$/i.test(f.name));
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    importToolbar.classList.remove("dragging");
    await importSVG(file);
  }, true);

  saveButton.addEventListener("click", () => {
    SaveLoad.save(
      drawing.lines,
      innerWidth,
      innerHeight,
      projectName.value
    );
    status.textContent = `Saved ${drawing.lines.length} line(s).`;
  });

  loadButton.addEventListener("click", () => {
    loadInput.click();
  });

  loadInput.addEventListener("change", async () => {
    await loadProject(loadInput.files[0]);
    loadInput.value = "";
  });

  loadButton.addEventListener("dragover", (event) => {
    event.preventDefault();
    loadButton.classList.add("dragging");
  });

  loadButton.addEventListener("dragleave", () => {
    loadButton.classList.remove("dragging");
  });

  loadButton.addEventListener("drop", async (event) => {
    event.preventDefault();
    loadButton.classList.remove("dragging");
    await loadProject(event.dataTransfer.files[0]);
  });

  clearButton.addEventListener("click", () => {
    if (isFollowing) {
      stopFollowing();
    }

    if (selection.selected.size > 0) {
      const result = selection.deleteSelected(drawing.lines);
      drawing.lines = result.remaining;
      drawing.activeLine = null;
      drawing.isDrawing = false;
      status.textContent = `REMOVED ${result.removed} SELECTED LINE(S).`;
    } else {
      drawing.clear();
      selection.reset();
    }
    if (mode === "select") setMode("draw");
    selectButton.classList.remove("active");
    selectButton.blur();
    following.clear();

    hideCoordinates();
    render();
  });

  addEventListener("resize", resize);
  drawSubtools.hidden = false;
  resize();
  XYTransport.setChangeHandler(name => {
    showMIDIState(name);
  });
  ensureMIDI();
})();
